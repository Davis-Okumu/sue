import {
    useId,
    useMemo,
    useState,
} from 'react'

import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    Clock3,
    Download,
    LoaderCircle,
    MapPin,
    Package,
    RefreshCw,
    Store,
    Truck,
} from 'lucide-react'

import {
    normalizeDeliveryMethod,
} from '../../hooks/useDeliveryMethods.js'

import './CheckoutDelivery.css'
import './EditorialCommerce.css'

/* =========================================================
   SUE — CHECKOUT DELIVERY
   ========================================================= */

const DEFAULT_CURRENCY = 'KES'

const EMPTY_METHODS = Object.freeze([])

const DEFAULT_SETTINGS = Object.freeze({
    title: 'Delivery method',

    description:
        'Choose how you would like to receive your books.',

    destinationTitle:
        'Delivery destination',

    editAddressLabel:
        'Edit address',

    methodsTitle:
        'Available delivery methods',

    pickupTitle:
        'Choose a collection point',

    pickupPlaceholder:
        'Select a pickup point',

    estimatedDeliveryLabel:
        'Estimated delivery',

    deliveryFeeLabel:
        'Estimated delivery fee',

    freeDeliveryLabel:
        'Free',

    unavailableLabel:
        'Unavailable',

    recommendedLabel:
        'Recommended',

    loadingMessage:
        'Finding available delivery options...',

    emptyTitle:
        'No delivery options available',

    emptyDescription:
        'Delivery options are currently unavailable for your selected destination.',

    incompleteDestinationMessage:
        'Complete your delivery address to view available delivery options.',

    disabledMessage:
        'Delivery selection is currently unavailable.',

    estimateNotice:
        'Delivery charges are estimates and will be confirmed before order submission.',

    backLabel:
        'Back to information',

    continueLabel:
        'Continue to payment',

    retryLabel:
        'Try again',

    showUnavailableMethods:
        true,

    showDestination:
        true,

    showDeliveryEstimate:
        true,

    showPricingNotice:
        true,
})

/* =========================================================
   HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function text(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

function normalizeId(value) {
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

function normalizeCurrency(value) {
    const currency =
        text(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : DEFAULT_CURRENCY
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

function normalizeSettings(
    configuration,
    providedSettings
) {
    const configuredSettings =
        configuration?.deliverySettings ??
        configuration?.delivery?.settings ??
        {}

    return {
        ...DEFAULT_SETTINGS,

        ...(
            isObject(configuredSettings)
                ? configuredSettings
                : {}
        ),

        ...(
            isObject(providedSettings)
                ? providedSettings
                : {}
        ),
    }
}

function formatAmount(
    value,
    currency,
    freeLabel = 'Free'
) {
    const amount =
        normalizeAmount(value)

    if (amount === null) {
        return 'Not available'
    }

    if (amount === 0) {
        return freeLabel
    }

    try {
        return new Intl.NumberFormat(
            'en-KE',
            {
                style: 'currency',

                currency:
                    normalizeCurrency(currency),

                minimumFractionDigits: 0,

                maximumFractionDigits: 2,
            }
        ).format(amount)
    } catch {
        return `${currency} ${amount.toFixed(2)}`
    }
}

function getErrorMessage(error) {
    if (typeof error === 'string') {
        return error.trim()
    }

    if (error instanceof Error) {
        return text(error.message)
    }

    return text(
        error?.message
    )
}

/* =========================================================
   DELIVERY DESTINATION
   ========================================================= */

function getDeliveryAddress(checkout) {
    return (
        checkout?.deliveryAddress ??
        checkout?.shippingAddress ??
        checkout?.address ??
        {}
    )
}

function getDestinationParts(address) {
    const values = [
        address?.addressLine1 ??
        address?.address_line_1,

        address?.area,

        address?.city ??
        address?.town,

        address?.county,

        address?.countryName ??
        address?.country,
    ]

    return Array.from(
        new Set(
            values
                .map(text)
                .filter(Boolean)
        )
    )
}

function normalizeLocation(value) {
    const location =
        text(value).toLowerCase()

    if (
        location === 'kenya' ||
        location === 'ken'
    ) {
        return 'ke'
    }

    return location
}

function matchesCoverage(
    values,
    destination
) {
    if (
        !Array.isArray(values) ||
        values.length === 0
    ) {
        return true
    }

    const normalizedDestination =
        normalizeLocation(destination)

    if (!normalizedDestination) {
        return false
    }

    return values.some(
        (value) =>
            normalizeLocation(
                typeof value === 'string'
                    ? value
                    : value?.code ??
                    value?.name
            ) === normalizedDestination
    )
}

/* =========================================================
   DELIVERY METHOD HELPERS
   ========================================================= */

function getDeliveryIcon(type) {
    switch (type) {
        case 'doorstep':
            return Truck

        case 'pickup':
            return MapPin

        case 'store':
            return Store

        case 'digital':
            return Download

        default:
            return Package
    }
}

function getDeliveryEstimate(method) {
    const explicitEstimate =
        text(method?.estimatedDelivery)

    if (explicitEstimate) {
        return explicitEstimate
    }

    const minimum =
        method?.minimumDeliveryDays

    const maximum =
        method?.maximumDeliveryDays

    const hasMinimum =
        Number.isInteger(minimum) &&
        minimum >= 0

    const hasMaximum =
        Number.isInteger(maximum) &&
        maximum >= 0

    if (
        hasMinimum &&
        hasMaximum
    ) {
        if (maximum < minimum) {
            return ''
        }

        if (minimum === maximum) {
            return minimum === 0
                ? 'Same day'
                : `${minimum} ${minimum === 1 ? 'day' : 'days'}`
        }

        return `${minimum}–${maximum} days`
    }

    if (hasMinimum) {
        return minimum === 0
            ? 'Same day or later'
            : `From ${minimum} ${minimum === 1 ? 'day' : 'days'}`
    }

    if (hasMaximum) {
        return maximum === 0
            ? 'Same day'
            : `Up to ${maximum} ${maximum === 1 ? 'day' : 'days'}`
    }

    return ''
}

function evaluateMethod(
    method,
    address
) {
    if (
        method.enabled !== true ||
        method.available !== true
    ) {
        return {
            ...method,

            available: false,

            unavailableReason:
                method.unavailableReason ||
                'This delivery method is currently unavailable.',
        }
    }

    const supported =
        matchesCoverage(
            method.supportedCountries,
            address?.countryCode ??
            address?.country
        ) &&
        matchesCoverage(
            method.supportedCounties,
            address?.county
        ) &&
        matchesCoverage(
            method.supportedCities,
            address?.city ??
            address?.town
        ) &&
        matchesCoverage(
            method.supportedAreas,
            address?.area
        )

    return {
        ...method,

        available:
            supported,

        unavailableReason:
            supported
                ? ''
                : 'This delivery method does not serve your selected destination.',
    }
}

/* =========================================================
   DELIVERY METHODS NORMALIZATION
   ========================================================= */

function prepareDeliveryMethods(
    methods,
    currency
) {
    if (!Array.isArray(methods)) {
        return []
    }

    const normalized =
        new Map()

    for (const source of methods) {
        const method =
            normalizeDeliveryMethod(
                source,
                currency
            )

        if (
            !method ||
            normalized.has(method.id)
        ) {
            continue
        }

        normalized.set(
            method.id,
            {
                ...method,

                supportedCountries:
                    source.supportedCountries ??
                    [],

                supportedCounties:
                    source.supportedCounties ??
                    [],

                supportedCities:
                    source.supportedCities ??
                    [],

                supportedAreas:
                    source.supportedAreas ??
                    [],
            }
        )
    }

    return Array.from(
        normalized.values()
    ).sort(
        (first, second) => {
            if (
                first.available !==
                second.available
            ) {
                return first.available
                    ? -1
                    : 1
            }

            return (
                first.sortOrder -
                second.sortOrder
            )
        }
    )
}

/* =========================================================
   DELIVERY DESTINATION CARD
   ========================================================= */

function DeliveryDestination({
    address,
    settings,
    disabled,
    onEdit,
}) {
    const destination =
        getDestinationParts(address)

    return (
        <div className="sue-checkout-delivery-destination">
            <div className="sue-checkout-delivery-destination-icon">
                <MapPin
                    size={21}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-checkout-delivery-destination-content">
                <span className="sue-checkout-delivery-destination-label">
                    {settings.destinationTitle}
                </span>

                <p>
                    {destination.length > 0
                        ? destination.join(', ')
                        : 'No delivery destination provided.'}
                </p>
            </div>

            {typeof onEdit === 'function' && (
                <button
                    type="button"
                    className="sue-checkout-delivery-text-button"
                    disabled={disabled}
                    onClick={onEdit}
                >
                    {settings.editAddressLabel}
                </button>
            )}
        </div>
    )
}

/* =========================================================
   DELIVERY METHOD CARD
   ========================================================= */

function DeliveryMethodCard({
    method,
    groupName,
    selected,
    disabled,
    settings,
    onSelect,
}) {
    const Icon =
        getDeliveryIcon(
            method.type
        )

    const estimate =
        getDeliveryEstimate(method)

    const unavailable =
        method.available !== true ||
        method.enabled !== true

    const isDisabled =
        disabled ||
        unavailable

    const className = [
        'sue-checkout-delivery-method',

        selected &&
        'sue-checkout-delivery-method--selected',

        unavailable &&
        'sue-checkout-delivery-method--unavailable',
    ]
        .filter(Boolean)
        .join(' ')

    return (
        <label className={className}>
            <input
                type="radio"
                className="sue-checkout-delivery-radio"
                name={groupName}
                value={method.id}
                checked={selected}
                disabled={isDisabled}
                onChange={() =>
                    onSelect(method)
                }
            />

            <span
                className="sue-checkout-delivery-radio-indicator"
                aria-hidden="true"
            >
                {selected && (
                    <span />
                )}
            </span>

            <span className="sue-checkout-delivery-method-icon">
                <Icon
                    size={23}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />
            </span>

            <span className="sue-checkout-delivery-method-content">
                <span className="sue-checkout-delivery-method-heading sue-v2-method-heading">
                    <span className="sue-checkout-delivery-method-name">
                        {method.name}
                    </span>

                    {method.recommended &&
                        !unavailable && (
                            <span className="sue-checkout-delivery-badge">
                                {settings.recommendedLabel}
                            </span>
                        )}
                </span>

                {method.provider && (
                    <span className="sue-checkout-delivery-provider">
                        {method.provider}
                    </span>
                )}

                {method.description && (
                    <span className="sue-checkout-delivery-method-description">
                        {method.description}
                    </span>
                )}

                {settings.showDeliveryEstimate &&
                    estimate &&
                    !unavailable && (
                        <span className="sue-checkout-delivery-estimate">
                            <Clock3
                                size={14}
                                aria-hidden="true"
                            />

                            {estimate}
                        </span>
                    )}

                {unavailable && (
                    <span className="sue-checkout-delivery-unavailable-reason">
                        {method.unavailableReason ||
                            settings.unavailableLabel}
                    </span>
                )}
            </span>

            <span className="sue-checkout-delivery-method-price">
                {unavailable
                    ? settings.unavailableLabel
                    : formatAmount(
                        method.fee,
                        method.currency,
                        settings.freeDeliveryLabel
                    )}
            </span>
        </label>
    )
}

/* =========================================================
   PICKUP POINT DETAILS
   ========================================================= */

function PickupPointDetails({
    point,
    settings,
}) {
    if (!point) {
        return null
    }

    const location = [
        point.address,
        point.area,
        point.city,
        point.county,
    ]
        .map(text)
        .filter(Boolean)

    return (
        <div className="sue-checkout-delivery-pickup-details">
            <div className="sue-checkout-delivery-pickup-details-icon">
                <MapPin
                    size={20}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-checkout-delivery-pickup-details-content">
                <strong>
                    {point.name}
                </strong>

                {location.length > 0 && (
                    <p>
                        {Array.from(
                            new Set(location)
                        ).join(', ')}
                    </p>
                )}

                {point.landmark && (
                    <p>
                        Landmark: {point.landmark}
                    </p>
                )}

                {point.openingHours && (
                    <p className="sue-checkout-delivery-pickup-hours">
                        <Clock3
                            size={14}
                            aria-hidden="true"
                        />

                        {point.openingHours}
                    </p>
                )}

                {point.fee !== null && (
                    <p>
                        {settings.deliveryFeeLabel}:{' '}

                        <strong>
                            {formatAmount(
                                point.fee,
                                point.currency,
                                settings.freeDeliveryLabel
                            )}
                        </strong>
                    </p>
                )}
            </div>

            <CheckCircle2
                size={19}
                className="sue-checkout-delivery-pickup-check"
                aria-hidden="true"
            />
        </div>
    )
}

/* =========================================================
   PICKUP POINT SELECTOR
   ========================================================= */

function PickupPointSelector({
    method,
    selectedPointId,
    disabled,
    settings,
    onChange,
}) {
    const selectId = useId()

    const points =
        method.pickupPoints.filter(
            (point) =>
                point.available === true &&
                point.enabled === true
        )

    const selectedPoint =
        points.find(
            (point) =>
                point.id === selectedPointId
        ) ?? null

    return (
        <div className="sue-checkout-delivery-pickup">
            <label
                htmlFor={selectId}
                className="sue-checkout-delivery-pickup-label"
            >
                {settings.pickupTitle}

                <span aria-hidden="true">
                    *
                </span>
            </label>

            <select
                id={selectId}
                className="sue-checkout-delivery-select"
                value={
                    selectedPoint?.id ?? ''
                }
                disabled={
                    disabled ||
                    points.length === 0
                }
                onChange={(event) =>
                    onChange(
                        event.target.value
                    )
                }
            >
                <option value="">
                    {settings.pickupPlaceholder}
                </option>

                {points.map((point) => (
                    <option
                        key={point.id}
                        value={point.id}
                    >
                        {point.name}

                        {point.area
                            ? ` — ${point.area}`
                            : ''}
                    </option>
                ))}
            </select>

            {points.length === 0 && (
                <p className="sue-checkout-delivery-field-error">
                    No collection points are currently available.
                </p>
            )}

            <PickupPointDetails
                point={selectedPoint}
                settings={settings}
            />
        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function DeliveryLoading({
    settings,
}) {
    return (
        <div
            className="sue-checkout-delivery-loading"
            role="status"
            aria-live="polite"
        >
            <div className="sue-checkout-delivery-loading-heading">
                <LoaderCircle
                    size={19}
                    className="sue-checkout-delivery-spinner"
                    aria-hidden="true"
                />

                <span>
                    {settings.loadingMessage}
                </span>
            </div>

            {[0, 1, 2].map((index) => (
                <div
                    key={index}
                    className="sue-checkout-delivery-skeleton"
                    aria-hidden="true"
                >
                    <span className="sue-checkout-delivery-skeleton-icon" />

                    <span className="sue-checkout-delivery-skeleton-content">
                        <span />

                        <span />
                    </span>

                    <span className="sue-checkout-delivery-skeleton-price" />
                </div>
            ))}
        </div>
    )
}

/* =========================================================
   EMPTY AND UNAVAILABLE STATE
   ========================================================= */

function DeliveryEmpty({
    settings,
    message,
    disabled,
    onRetry,
}) {
    return (
        <div className="sue-checkout-delivery-empty">
            <span className="sue-checkout-delivery-empty-icon">
                <Package
                    size={29}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </span>

            <h3>
                {settings.emptyTitle}
            </h3>

            <p>
                {message ||
                    settings.emptyDescription}
            </p>

            {typeof onRetry === 'function' && (
                <button
                    type="button"
                    className="sue-checkout-delivery-secondary-button"
                    disabled={disabled}
                    onClick={onRetry}
                >
                    <RefreshCw
                        size={16}
                        aria-hidden="true"
                    />

                    {settings.retryLabel}
                </button>
            )}
        </div>
    )
}

/* =========================================================
   CHECKOUT DELIVERY COMPONENT
   ========================================================= */

export default function CheckoutDelivery({
    checkout = {},

    configuration = null,

    settings: providedSettings,

    deliveryMethods: providedMethods,

    currency: providedCurrency,

    disabled = false,

    busy = false,

    isLoading = false,

    error = null,

    deliveryStatus = '',

    deliveryMessage = '',

    onChange,

    onComplete,

    onBack,

    onRetry,

    onRequestQuote,

    className = '',
}) {
    const groupName = useId()

    const [
        validationError,
        setValidationError,
    ] = useState('')

    /* =====================================================
       COMPONENT SETTINGS
       ===================================================== */

    const settings = useMemo(
        () =>
            normalizeSettings(
                configuration,
                providedSettings
            ),
        [
            configuration,
            providedSettings,
        ]
    )

    const currency =
        normalizeCurrency(
            providedCurrency ??
            configuration?.currency ??
            checkout?.currency
        )

    /* =====================================================
       DELIVERY METHODS

       Only use explicitly supplied delivery methods.

       Never reuse delivery methods from an old quote
       after the customer's destination has changed.
       ===================================================== */

    const methodsSource =
        Array.isArray(providedMethods)
            ? providedMethods
            : EMPTY_METHODS

    const methods = useMemo(
        () =>
            prepareDeliveryMethods(
                methodsSource,
                currency
            ),
        [
            methodsSource,
            currency,
        ]
    )

    /* =====================================================
       DELIVERY DESTINATION
       ===================================================== */

    const address =
        getDeliveryAddress(checkout)

    const evaluatedMethods =
        methods.map(
            (method) =>
                evaluateMethod(
                    method,
                    address
                )
        )

    const visibleMethods =
        settings.showUnavailableMethods
            ? evaluatedMethods
            : evaluatedMethods.filter(
                (method) =>
                    method.available === true
            )

    const availableMethods =
        evaluatedMethods.filter(
            (method) =>
                method.available === true &&
                method.enabled === true
        )

    /* =====================================================
       SELECTED DELIVERY METHOD
       ===================================================== */

    const selectedMethodId =
        normalizeId(
            checkout.deliveryMethodId
        )

    const selectedPointId =
        normalizeId(
            checkout.pickupPointId
        )

    const selectedMethod =
        availableMethods.find(
            (method) =>
                method.id ===
                selectedMethodId
        ) ?? null

    const selectedPoint =
        selectedMethod?.pickupPoints.find(
            (point) =>
                point.id === selectedPointId &&
                point.available === true &&
                point.enabled === true
        ) ?? null

    /* =====================================================
       COMPONENT STATUS
       ===================================================== */

    const requestError =
        getErrorMessage(error)

    const deliveryUnavailable =
        deliveryStatus === 'disabled' ||
        deliveryStatus === 'unavailable' ||
        deliveryStatus ===
        'incomplete_destination'

    const isDisabled =
        disabled ||
        busy ||
        isLoading ||
        deliveryUnavailable ||
        Boolean(requestError)

    const requiresPickupPoint =
        selectedMethod?.requiresPickupPoint === true

    const selectionValid =
        Boolean(selectedMethod) &&
        (
            !requiresPickupPoint ||
            Boolean(selectedPoint)
        )

    const canContinue =
        !isDisabled &&
        selectionValid &&
        typeof onChange === 'function' &&
        typeof onComplete === 'function'

    /* =====================================================
       DELIVERY FEE ESTIMATE
       ===================================================== */

    const estimatedFee =
        selectionValid
            ? selectedPoint?.fee ??
            selectedMethod?.fee ??
            null
            : null

    const estimatedCurrency =
        selectedPoint?.currency ??
        selectedMethod?.currency ??
        currency

    /* =====================================================
       DELIVERY METHOD SELECTION
       ===================================================== */

    function handleMethodSelect(method) {
        if (
            isDisabled ||
            method.available !== true ||
            method.enabled !== true ||
            typeof onChange !== 'function'
        ) {
            return
        }

        if (
            method.id === selectedMethodId
        ) {
            return
        }

        setValidationError('')

        onChange({
            deliveryMethodId:
                method.id,

            pickupPointId:
                '',

            paymentMethod:
                '',

            quote:
                null,

            acceptedTerms:
                false,

            acceptedPrivacyPolicy:
                false,
        })
    }

    /* =====================================================
       PICKUP POINT SELECTION
       ===================================================== */

    function handlePickupPointChange(value) {
        if (
            isDisabled ||
            !selectedMethod ||
            typeof onChange !== 'function'
        ) {
            return
        }

        const pickupPointId =
            normalizeId(value)

        const point =
            selectedMethod.pickupPoints.find(
                (entry) =>
                    entry.id === pickupPointId &&
                    entry.available === true &&
                    entry.enabled === true
            )

        if (
            pickupPointId &&
            !point
        ) {
            setValidationError(
                'Please select an available collection point.'
            )

            return
        }

        setValidationError('')

        onChange({
            pickupPointId:
                point?.id ?? '',

            paymentMethod:
                '',

            quote:
                null,

            acceptedTerms:
                false,

            acceptedPrivacyPolicy:
                false,
        })
    }

    /* =====================================================
       RETRY DELIVERY OPTIONS
       ===================================================== */

    function handleRetry() {
        if (
            disabled ||
            busy ||
            isLoading ||
            typeof onRetry !== 'function'
        ) {
            return
        }

        setValidationError('')

        onRetry()
    }

    /* =====================================================
       COMPLETE DELIVERY STEP
       ===================================================== */

    async function handleContinue() {
        if (isDisabled) {
            return
        }

        if (!selectedMethod) {
            setValidationError(
                'Please select an available delivery method.'
            )

            return
        }

        if (
            requiresPickupPoint &&
            !selectedPoint
        ) {
            setValidationError(
                'Please select a collection point.'
            )

            return
        }

        if (
            typeof onComplete !== 'function'
        ) {
            return
        }

        setValidationError('')

        const selection = {
            deliveryMethodId:
                selectedMethod.id,

            pickupPointId:
                requiresPickupPoint
                    ? selectedPoint.id
                    : '',

            paymentMethod:
                '',

            acceptedTerms:
                false,

            acceptedPrivacyPolicy:
                false,

            quote:
                null,
        }

        try {
            /*
             * Quote requests are delegated to the parent.
             *
             * The parent must validate the returned quote
             * against the current authoritative cart and
             * delivery selection.
             */

            if (
                typeof onRequestQuote ===
                'function'
            ) {
                const result =
                    await onRequestQuote({
                        deliveryMethodId:
                            selection.deliveryMethodId,

                        pickupPointId:
                            selection.pickupPointId,

                        deliveryAddress:
                            address,
                    })

                if (
                    !result ||
                    result.valid !== true
                ) {
                    setValidationError(
                        'Delivery pricing could not be confirmed. Please try again.'
                    )

                    return
                }

                selection.quote =
                    result
            }

            await onComplete(selection)
        } catch {
            setValidationError(
                'Unable to complete delivery selection. Please try again.'
            )
        }
    }

    /* =====================================================
       DISPLAY MESSAGES
       ===================================================== */

    const emptyMessage =
        deliveryMessage ||
        (
            deliveryStatus ===
                'incomplete_destination'
                ? settings.incompleteDestinationMessage
                : deliveryUnavailable
                    ? settings.disabledMessage
                    : settings.emptyDescription
        )

    const showMethods =
        !isLoading &&
        !requestError &&
        !deliveryUnavailable &&
        visibleMethods.length > 0

    const showEmpty =
        !isLoading &&
        !requestError &&
        (
            deliveryUnavailable ||
            visibleMethods.length === 0
        )

    const rootClassName = [
        'sue-checkout-delivery sue-v2-commerce sue-v2-checkout-delivery',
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
            aria-busy={
                isLoading || busy
            }
        >
            <header className="sue-checkout-delivery-header">
                <div className="sue-checkout-delivery-header-icon">
                    <Truck
                        size={24}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />
                </div>

                <div>
                    <h2>
                        {settings.title}
                    </h2>

                    <p>
                        {settings.description}
                    </p>
                </div>
            </header>

            {settings.showDestination && (
                <DeliveryDestination
                    address={address}
                    settings={settings}
                    disabled={
                        busy ||
                        isLoading
                    }
                    onEdit={onBack}
                />
            )}

            {isLoading && (
                <DeliveryLoading
                    settings={settings}
                />
            )}

            {!isLoading &&
                requestError && (
                    <div
                        className="sue-checkout-delivery-alert sue-checkout-delivery-alert--error"
                        role="alert"
                    >
                        <AlertCircle
                            size={20}
                            aria-hidden="true"
                        />

                        <div>
                            <strong>
                                Unable to load delivery options
                            </strong>

                            <p>
                                {requestError}
                            </p>

                            {typeof onRetry === 'function' && (
                                <button
                                    type="button"
                                    className="sue-checkout-delivery-text-button"
                                    disabled={
                                        disabled || busy
                                    }
                                    onClick={handleRetry}
                                >
                                    <RefreshCw
                                        size={14}
                                        aria-hidden="true"
                                    />

                                    {settings.retryLabel}
                                </button>
                            )}
                        </div>
                    </div>
                )}

            {showEmpty && (
                <DeliveryEmpty
                    settings={settings}
                    message={emptyMessage}
                    disabled={
                        disabled || busy
                    }
                    onRetry={
                        deliveryStatus ===
                            'incomplete_destination'
                            ? undefined
                            : typeof onRetry === 'function'
                                ? handleRetry
                                : undefined
                    }
                />
            )}

            {showMethods && (
                <fieldset
                    className="sue-checkout-delivery-fieldset"
                    disabled={isDisabled}
                >
                    <legend>
                        {settings.methodsTitle}
                    </legend>

                    <div className="sue-checkout-delivery-methods">
                        {visibleMethods.map((method) => (
                            <DeliveryMethodCard
                                key={method.id}
                                method={method}
                                groupName={groupName}
                                selected={
                                    selectedMethod?.id ===
                                    method.id
                                }
                                disabled={isDisabled}
                                settings={settings}
                                onSelect={
                                    handleMethodSelect
                                }
                            />
                        ))}
                    </div>

                    {availableMethods.length === 0 && (
                        <p
                            className="sue-checkout-delivery-field-error"
                            role="status"
                        >
                            {settings.emptyDescription}
                        </p>
                    )}
                </fieldset>
            )}

            {showMethods &&
                selectedMethod &&
                requiresPickupPoint && (
                    <PickupPointSelector
                        method={selectedMethod}
                        selectedPointId={
                            selectedPointId
                        }
                        disabled={isDisabled}
                        settings={settings}
                        onChange={
                            handlePickupPointChange
                        }
                    />
                )}

            {showMethods &&
                selectionValid &&
                estimatedFee !== null && (
                    <div className="sue-checkout-delivery-total">
                        <div>
                            <span className="sue-checkout-delivery-total-label">
                                {settings.deliveryFeeLabel}
                            </span>

                            <span className="sue-checkout-delivery-total-method">
                                {selectedMethod.name}
                            </span>
                        </div>

                        <strong>
                            {formatAmount(
                                estimatedFee,
                                estimatedCurrency,
                                settings.freeDeliveryLabel
                            )}
                        </strong>
                    </div>
                )}

            {showMethods &&
                selectionValid &&
                settings.showPricingNotice && (
                    <div className="sue-checkout-delivery-notice">
                        <Check
                            size={17}
                            aria-hidden="true"
                        />

                        <p>
                            {settings.estimateNotice}
                        </p>
                    </div>
                )}

            {validationError && (
                <div
                    className="sue-checkout-delivery-alert sue-checkout-delivery-alert--error"
                    role="alert"
                >
                    <AlertCircle
                        size={18}
                        aria-hidden="true"
                    />

                    <p>
                        {validationError}
                    </p>
                </div>
            )}

            <footer className="sue-checkout-delivery-actions">
                {typeof onBack === 'function' && (
                    <button
                        type="button"
                        className="sue-checkout-delivery-back-button"
                        disabled={busy}
                        onClick={onBack}
                    >
                        <ArrowLeft
                            size={17}
                            aria-hidden="true"
                        />

                        {settings.backLabel}
                    </button>
                )}

                <button
                    type="button"
                    className="sue-checkout-delivery-continue-button"
                    disabled={!canContinue}
                    onClick={handleContinue}
                >
                    {busy ? (
                        <>
                            <LoaderCircle
                                size={18}
                                className="sue-checkout-delivery-spinner"
                                aria-hidden="true"
                            />

                            Processing...
                        </>
                    ) : (
                        <>
                            {settings.continueLabel}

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