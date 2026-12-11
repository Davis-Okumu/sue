import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    getDeliveryMethods,
    getOrdersServiceStatus,
    getOrderErrorMessage,
} from '../services/orders.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

/* =========================================================
   SUE — DELIVERY METHODS HOOK
   ========================================================= */

const SERVICE_STATUS = getOrdersServiceStatus()

const DEFAULT_CURRENCY = 'KES'

const MAX_DESTINATION_LENGTH = 120

const MAX_DELIVERY_METHODS = 100

const MAX_PICKUP_POINTS = 500

/* =========================================================
   DELIVERY STATUS
   ========================================================= */

export const DELIVERY_STATUS = Object.freeze({
    DISABLED: 'disabled',
    UNAVAILABLE: 'unavailable',
    INCOMPLETE_DESTINATION: 'incomplete_destination',
    LOADING: 'loading',
    READY: 'ready',
    EMPTY: 'empty',
    ERROR: 'error',
})

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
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

function normalizeNumber(
    value,
    fallback = null
) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return fallback
    }

    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return fallback
    }

    if (
        typeof value === 'string' &&
        !value.trim()
    ) {
        return fallback
    }

    const number = Number(value)

    return Number.isFinite(number) &&
        number >= 0
        ? number
        : fallback
}

function normalizeInteger(
    value,
    fallback = null
) {
    const number =
        normalizeNumber(value)

    return Number.isInteger(number)
        ? number
        : fallback
}

function normalizeCurrency(
    value,
    fallback = DEFAULT_CURRENCY
) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : fallback
}

function normalizeCountry(value) {
    const country =
        normalizeText(value).toUpperCase()

    if (
        country === 'KENYA' ||
        country === 'KEN'
    ) {
        return 'KE'
    }

    return /^[A-Z]{2}$/.test(country)
        ? country
        : ''
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

/* =========================================================
   DELIVERY DESTINATION
   ========================================================= */

export function normalizeDeliveryDestination(
    destination = {}
) {
    const source = isObject(destination)
        ? destination
        : {}

    return {
        country: normalizeCountry(
            source.countryCode ??
            source.country_code ??
            source.country
        ),

        county: normalizeText(
            source.county ??
            source.region ??
            source.state
        ).slice(
            0,
            MAX_DESTINATION_LENGTH
        ),

        city: normalizeText(
            source.city ??
            source.town
        ).slice(
            0,
            MAX_DESTINATION_LENGTH
        ),

        area: normalizeText(
            source.area ??
            source.neighborhood ??
            source.neighbourhood ??
            source.suburb
        ).slice(
            0,
            MAX_DESTINATION_LENGTH
        ),
    }
}

/* =========================================================
   DESTINATION VALIDATION
   ========================================================= */

export function isValidDeliveryDestination(
    destination
) {
    if (!isObject(destination)) {
        return false
    }

    return (
        /^[A-Z]{2}$/.test(
            destination.country
        ) &&
        Boolean(destination.county) &&
        Boolean(destination.city)
    )
}

/* =========================================================
   DELIVERY METHOD TYPES
   ========================================================= */

function normalizeDeliveryType(value) {
    const type = normalizeText(value)
        .toLowerCase()
        .replace(/[\s-]+/g, '_')

    switch (type) {
        case 'doorstep':
        case 'door_to_door':
        case 'home':
        case 'home_delivery':
        case 'courier':
        case 'standard':
        case 'express':
        case 'delivery':
        case 'shipping':
            return 'doorstep'

        case 'pickup':
        case 'pickup_point':
        case 'collection':
        case 'collection_point':
            return 'pickup'

        case 'store':
        case 'store_pickup':
        case 'in_store':
        case 'click_and_collect':
            return 'store'

        case 'digital':
        case 'digital_delivery':
        case 'download':
            return 'digital'

        default:
            return 'unknown'
    }
}

/* =========================================================
   PICKUP POINT NORMALIZATION
   ========================================================= */

export function normalizePickupPoint(
    pickupPoint,
    defaultCurrency = DEFAULT_CURRENCY
) {
    if (!isObject(pickupPoint)) {
        return null
    }

    const id = normalizeIdentifier(
        pickupPoint.publicId ??
        pickupPoint.id ??
        pickupPoint.code
    )

    const name = normalizeText(
        pickupPoint.name ??
        pickupPoint.label
    )

    if (!id || !name) {
        return null
    }

    const fee = normalizeNumber(
        pickupPoint.fee ??
        pickupPoint.price ??
        pickupPoint.cost
    )

    const currency = normalizeCurrency(
        pickupPoint.currency,
        defaultCurrency
    )

    const enabled =
        pickupPoint.enabled !== false

    const available =
        enabled &&
        pickupPoint.available === true &&
        currency === defaultCurrency

    return {
        id,

        code: normalizeText(
            pickupPoint.code
        ),

        name,

        description: normalizeText(
            pickupPoint.description
        ),

        address: normalizeText(
            pickupPoint.address ??
            pickupPoint.addressLine1 ??
            pickupPoint.address_line_1
        ),

        country: normalizeCountry(
            pickupPoint.countryCode ??
            pickupPoint.country
        ),

        county: normalizeText(
            pickupPoint.county
        ),

        city: normalizeText(
            pickupPoint.city ??
            pickupPoint.town
        ),

        area: normalizeText(
            pickupPoint.area
        ),

        landmark: normalizeText(
            pickupPoint.landmark
        ),

        openingHours: normalizeText(
            pickupPoint.openingHours ??
            pickupPoint.opening_hours
        ),

        fee,

        price: fee,

        currency,

        enabled,

        available,

        sortOrder: normalizeInteger(
            pickupPoint.sortOrder ??
            pickupPoint.sort_order,
            0
        ),
    }
}

/* =========================================================
   PICKUP POINT COLLECTION
   ========================================================= */

function normalizePickupPoints(
    pickupPoints,
    currency
) {
    if (!Array.isArray(pickupPoints)) {
        return []
    }

    const points = new Map()

    for (const source of pickupPoints) {
        const point =
            normalizePickupPoint(
                source,
                currency
            )

        if (
            !point ||
            points.has(point.id)
        ) {
            continue
        }

        points.set(
            point.id,
            point
        )

        if (
            points.size >=
            MAX_PICKUP_POINTS
        ) {
            break
        }
    }

    return Array.from(
        points.values()
    ).sort(
        (first, second) =>
            first.sortOrder -
            second.sortOrder
    )
}

/* =========================================================
   DELIVERY METHOD NORMALIZATION
   ========================================================= */

export function normalizeDeliveryMethod(
    method,
    defaultCurrency = DEFAULT_CURRENCY
) {
    if (!isObject(method)) {
        return null
    }

    const id = normalizeIdentifier(
        method.publicId ??
        method.id ??
        method.code
    )

    const name = normalizeText(
        method.name ??
        method.label
    )

    if (!id || !name) {
        return null
    }

    const type =
        normalizeDeliveryType(
            method.type
        )

    const fee = normalizeNumber(
        method.fee ??
        method.price ??
        method.cost
    )

    const currency = normalizeCurrency(
        method.currency,
        defaultCurrency
    )

    const minimumDeliveryDays =
        normalizeInteger(
            method.minimumDeliveryDays ??
            method.minimumDays ??
            method.minDeliveryDays ??
            method.minimum_delivery_days
        )

    const maximumDeliveryDays =
        normalizeInteger(
            method.maximumDeliveryDays ??
            method.maximumDays ??
            method.maxDeliveryDays ??
            method.maximum_delivery_days
        )

    const requiresPickupPoint =
        method.requiresPickupPoint === true ||
        method.requires_pickup_point === true ||
        type === 'pickup' ||
        type === 'store'

    const requiresAddress =
        method.requiresAddress == null
            ? type === 'doorstep'
            : method.requiresAddress === true

    const pickupPoints =
        normalizePickupPoints(
            method.pickupPoints ??
            method.pickup_points,
            currency
        )

    const availablePickupPoints =
        pickupPoints.filter(
            (point) =>
                point.available === true
        )

    const enabled =
        method.enabled !== false

    const hasValidDeliveryRange =
        minimumDeliveryDays === null ||
        maximumDeliveryDays === null ||
        maximumDeliveryDays >=
            minimumDeliveryDays

    const available =
        enabled &&
        method.available === true &&
        type !== 'unknown' &&
        fee !== null &&
        currency === defaultCurrency &&
        hasValidDeliveryRange &&
        (
            !requiresPickupPoint ||
            availablePickupPoints.length > 0
        )

    let unavailableReason =
        normalizeText(
            method.unavailableReason ??
            method.unavailable_reason
        )

    if (
        !available &&
        !unavailableReason
    ) {
        if (!enabled) {
            unavailableReason =
                'This delivery method is disabled.'
        } else if (type === 'unknown') {
            unavailableReason =
                'This delivery method is not supported.'
        } else if (fee === null) {
            unavailableReason =
                'Delivery pricing is currently unavailable.'
        } else if (
            currency !== defaultCurrency
        ) {
            unavailableReason =
                'This delivery method uses a different currency.'
        } else if (
            !hasValidDeliveryRange
        ) {
            unavailableReason =
                'The estimated delivery period is unavailable.'
        } else if (
            requiresPickupPoint &&
            availablePickupPoints.length === 0
        ) {
            unavailableReason =
                'No pickup points are currently available.'
        } else {
            unavailableReason =
                'This delivery method is unavailable for your destination.'
        }
    }

    return {
        id,

        code: normalizeText(
            method.code
        ),

        name,

        description: normalizeText(
            method.description
        ),

        type,

        provider: normalizeText(
            method.provider
        ),

        fee,

        price: fee,

        currency,

        estimatedDelivery: normalizeText(
            method.estimatedDelivery ??
            method.estimated_delivery
        ),

        minimumDeliveryDays,

        maximumDeliveryDays,

        minimumDays:
            minimumDeliveryDays,

        maximumDays:
            maximumDeliveryDays,

        requiresAddress,

        requiresPickupPoint,

        pickupPoints,

        availablePickupPoints,

        enabled,

        available,

        recommended:
            method.recommended === true,

        unavailableReason,

        sortOrder: normalizeInteger(
            method.sortOrder ??
            method.sort_order,
            0
        ),
    }
}

/* =========================================================
   DELIVERY METHOD COLLECTION
   ========================================================= */

function normalizeDeliveryMethods(
    methods,
    currency
) {
    if (!Array.isArray(methods)) {
        throw new Error(
            'Invalid delivery methods response.'
        )
    }

    const normalizedMethods =
        new Map()

    for (const source of methods) {
        const method =
            normalizeDeliveryMethod(
                source,
                currency
            )

        if (
            !method ||
            normalizedMethods.has(
                method.id
            )
        ) {
            continue
        }

        normalizedMethods.set(
            method.id,
            method
        )

        if (
            normalizedMethods.size >=
            MAX_DELIVERY_METHODS
        ) {
            break
        }
    }

    return Array.from(
        normalizedMethods.values()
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
   INITIAL STATE
   ========================================================= */

function createInitialState() {
    return {
        requestKey: null,

        methods: [],

        error: null,

        lastFetchedAt: null,
    }
}

/* =========================================================
   DELIVERY METHODS HOOK
   ========================================================= */

/**
 * Retrieves delivery methods for a specific destination.
 *
 * No delivery methods or pickup points are fabricated
 * when the backend is unavailable.
 *
 * Delivery fees returned here are estimates until
 * confirmed by an authoritative checkout quote.
 */

export function useDeliveryMethods({
    enabled = false,

    destination = null,

    currency = DEFAULT_CURRENCY,

    selectedMethodId = '',

    selectedPickupPointId = '',

    requestScope = 'checkout',

    debounceDelay = 300,

    refreshOnReconnect = true,
} = {}) {
    const [state, setState] = useState(
        createInitialState
    )

    const [
        requestVersion,
        setRequestVersion,
    ] = useState(0)

    /* =====================================================
       SERVICE AVAILABILITY
       ===================================================== */

    const serviceAvailable =
        SERVICE_STATUS.isMock === false &&
        SERVICE_STATUS.ordersEnabled === true &&
        SERVICE_STATUS.checkoutEnabled === true &&
        SERVICE_STATUS.shippingEnabled === true

    /* =====================================================
       DESTINATION NORMALIZATION
       ===================================================== */

    const normalizedDestination =
        normalizeDeliveryDestination(
            destination
        )

    const country =
        normalizedDestination.country

    const county =
        normalizedDestination.county

    const city =
        normalizedDestination.city

    const area =
        normalizedDestination.area

    const resolvedCurrency =
        normalizeCurrency(currency)

    const destinationComplete =
        isValidDeliveryDestination(
            normalizedDestination
        )

    const resolvedScope =
        normalizeIdentifier(
            requestScope
        ) || 'checkout'

    /* =====================================================
       REQUEST ELIGIBILITY
       ===================================================== */

    const canFetch =
        enabled === true &&
        serviceAvailable &&
        destinationComplete

    const resolvedDebounceDelay =
        Math.min(
            Math.max(
                normalizeInteger(
                    debounceDelay,
                    300
                ),
                0
            ),
            2000
        )

    const requestKey = JSON.stringify([
        resolvedScope,
        country,
        county,
        city,
        area,
        resolvedCurrency,
        canFetch,
        requestVersion,
    ])

    /* =====================================================
       MANUAL REFRESH
       ===================================================== */

    const refresh = useCallback(() => {
        if (!canFetch) {
            return false
        }

        setRequestVersion(
            (previous) =>
                previous + 1
        )

        return true
    }, [canFetch])

    /* =====================================================
       DELIVERY METHODS RETRIEVAL
       ===================================================== */

    useEffect(() => {
        if (!canFetch) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function fetchMethods() {
            try {
                const response =
                    await getDeliveryMethods(
                        {
                            country,

                            county,

                            city,

                            area,
                        },
                        {
                            signal:
                                controller.signal,

                            headers: {
                                'Cache-Control':
                                    'no-cache',
                            },
                        }
                    )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                const methods =
                    normalizeDeliveryMethods(
                        response,
                        resolvedCurrency
                    )

                setState({
                    requestKey,

                    methods,

                    error: null,

                    lastFetchedAt:
                        new Date().toISOString(),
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
                    requestKey,

                    methods: [],

                    error,

                    lastFetchedAt: null,
                })
            }
        }

        const timeoutId = setTimeout(
            fetchMethods,
            resolvedDebounceDelay
        )

        return () => {
            active = false

            clearTimeout(timeoutId)

            controller.abort()
        }
    }, [
        canFetch,
        requestKey,
        country,
        county,
        city,
        area,
        resolvedCurrency,
        resolvedDebounceDelay,
    ])

    /* =====================================================
       NETWORK RECONNECTION
       ===================================================== */

    useEffect(() => {
        if (
            !canFetch ||
            !refreshOnReconnect ||
            typeof window === 'undefined'
        ) {
            return undefined
        }

        function handleOnline() {
            refresh()
        }

        window.addEventListener(
            'online',
            handleOnline
        )

        return () => {
            window.removeEventListener(
                'online',
                handleOnline
            )
        }
    }, [
        canFetch,
        refreshOnReconnect,
        refresh,
    ])

    /* =====================================================
       CURRENT REQUEST STATE

       Results from previous destinations must not be
       displayed as current delivery options.
       ===================================================== */

    const currentState =
        canFetch &&
        state.requestKey === requestKey
            ? state
            : null

    const methods = useMemo(
        () =>
            currentState?.methods ?? [],
        [currentState]
    )

    const error =
        currentState?.error ?? null

    /* =====================================================
       AVAILABLE DELIVERY METHODS
       ===================================================== */

    const availableMethods = useMemo(
        () =>
            methods.filter(
                (method) =>
                    method.enabled === true &&
                    method.available === true
            ),
        [methods]
    )

    const unavailableMethods = useMemo(
        () =>
            methods.filter(
                (method) =>
                    method.available !== true ||
                    method.enabled !== true
            ),
        [methods]
    )

    /* =====================================================
       SELECTED DELIVERY METHOD
       ===================================================== */

    const resolvedSelectedMethodId =
        normalizeIdentifier(
            selectedMethodId
        )

    const selectedMethod = useMemo(
        () =>
            methods.find(
                (method) =>
                    method.id ===
                    resolvedSelectedMethodId
            ) ?? null,
        [
            methods,
            resolvedSelectedMethodId,
        ]
    )

    const isSelectedMethodAvailable =
        selectedMethod?.enabled === true &&
        selectedMethod?.available === true

    /* =====================================================
       SELECTED METHOD PICKUP POINTS
       ===================================================== */

    const pickupPoints = useMemo(
        () =>
            isSelectedMethodAvailable
                ? selectedMethod.pickupPoints
                : [],
        [
            selectedMethod,
            isSelectedMethodAvailable,
        ]
    )

    const availablePickupPoints = useMemo(
        () =>
            pickupPoints.filter(
                (point) =>
                    point.enabled === true &&
                    point.available === true
            ),
        [pickupPoints]
    )

    /* =====================================================
       SELECTED PICKUP POINT
       ===================================================== */

    const resolvedSelectedPickupPointId =
        normalizeIdentifier(
            selectedPickupPointId
        )

    const selectedPickupPoint = useMemo(
        () =>
            availablePickupPoints.find(
                (point) =>
                    point.id ===
                    resolvedSelectedPickupPointId
            ) ?? null,
        [
            availablePickupPoints,
            resolvedSelectedPickupPointId,
        ]
    )

    const requiresPickupPoint =
        selectedMethod?.requiresPickupPoint === true

    const requiresAddress =
        selectedMethod?.requiresAddress === true

    /* =====================================================
       DELIVERY SELECTION VALIDATION
       ===================================================== */

    const isSelectionValid =
        Boolean(currentState) &&
        !error &&
        isSelectedMethodAvailable &&
        (
            !requiresPickupPoint ||
            Boolean(selectedPickupPoint)
        )

    const hasInvalidSelection =
        Boolean(currentState) &&
        Boolean(resolvedSelectedMethodId) &&
        !isSelectionValid

    /* =====================================================
       DELIVERY FEE ESTIMATE
       ===================================================== */

    const estimatedDeliveryFee =
        isSelectionValid
            ? selectedPickupPoint?.fee ??
              selectedMethod?.fee ??
              null
            : null

    /* =====================================================
       DELIVERY STATUS
       ===================================================== */

    const status = !enabled
        ? DELIVERY_STATUS.DISABLED
        : !serviceAvailable
            ? DELIVERY_STATUS.UNAVAILABLE
            : !destinationComplete
                ? DELIVERY_STATUS.INCOMPLETE_DESTINATION
                : !currentState
                    ? DELIVERY_STATUS.LOADING
                    : error
                        ? DELIVERY_STATUS.ERROR
                        : availableMethods.length === 0
                            ? DELIVERY_STATUS.EMPTY
                            : DELIVERY_STATUS.READY

    const isLoading =
        status === DELIVERY_STATUS.LOADING

    const isReady =
        status === DELIVERY_STATUS.READY

    const isEmpty =
        status === DELIVERY_STATUS.EMPTY

    const isUnavailable =
        status === DELIVERY_STATUS.UNAVAILABLE

    const hasError =
        status === DELIVERY_STATUS.ERROR

    /* =====================================================
       DELIVERY ERROR MESSAGE
       ===================================================== */

    const errorMessage = error
        ? getOrderErrorMessage(error)
        : ''

    /* =====================================================
       DELIVERY STATUS MESSAGE
       ===================================================== */

    let message = ''

    switch (status) {
        case DELIVERY_STATUS.DISABLED:
            message =
                'Delivery selection is currently disabled.'
            break

        case DELIVERY_STATUS.UNAVAILABLE:
            message =
                'Delivery services are currently unavailable.'
            break

        case DELIVERY_STATUS.INCOMPLETE_DESTINATION:
            message =
                'Complete your delivery address to view available delivery methods.'
            break

        case DELIVERY_STATUS.LOADING:
            message =
                'Retrieving delivery options...'
            break

        case DELIVERY_STATUS.EMPTY:
            message =
                'No delivery methods are currently available for your destination.'
            break

        case DELIVERY_STATUS.ERROR:
            message =
                errorMessage ||
                'Unable to retrieve delivery options.'
            break

        default:
            break
    }

    /* =====================================================
       DELIVERY METHOD LOOKUP
       ===================================================== */

    const getMethod = useCallback(
        (identifier) => {
            const id =
                normalizeIdentifier(
                    identifier
                )

            return methods.find(
                (method) =>
                    method.id === id
            ) ?? null
        },
        [methods]
    )

    /* =====================================================
       PICKUP POINT LOOKUP
       ===================================================== */

    const getPickupPoint = useCallback(
        (
            methodIdentifier,
            pickupIdentifier
        ) => {
            const method =
                getMethod(
                    methodIdentifier
                )

            const pickupId =
                normalizeIdentifier(
                    pickupIdentifier
                )

            return method?.pickupPoints.find(
                (point) =>
                    point.id === pickupId
            ) ?? null
        },
        [getMethod]
    )

    /* =====================================================
       PUBLIC HOOK VALUE
       ===================================================== */

    return {
        /* Configuration */

        enabled:
            enabled === true,

        serviceAvailable,

        serviceStatus:
            SERVICE_STATUS,

        currency:
            resolvedCurrency,

        /* Destination */

        destination:
            normalizedDestination,

        destinationComplete,

        canFetch,

        /* Delivery methods */

        methods,

        deliveryMethods:
            methods,

        availableMethods,

        unavailableMethods,

        totalMethods:
            methods.length,

        availableMethodCount:
            availableMethods.length,

        hasAvailableMethods:
            availableMethods.length > 0,

        /* Selected delivery method */

        selectedMethod,

        selectedMethodId:
            resolvedSelectedMethodId,

        isSelectedMethodAvailable,

        requiresAddress,

        requiresPickupPoint,

        /* Pickup points */

        pickupPoints,

        availablePickupPoints,

        selectedPickupPoint,

        selectedPickupPointId:
            resolvedSelectedPickupPointId,

        hasAvailablePickupPoints:
            availablePickupPoints.length > 0,

        /* Selection validation */

        isSelectionValid,

        hasInvalidSelection,

        canContinue:
            isReady &&
            isSelectionValid,

        /* Delivery pricing */

        estimatedDeliveryFee,

        deliveryFee:
            estimatedDeliveryFee,

        pricingSource:
            'delivery-estimate',

        requiresQuoteValidation:
            true,

        /* Request status */

        status,

        isLoading,

        isReady,

        isEmpty,

        isUnavailable,

        hasError,

        error,

        errorMessage,

        message,

        lastFetchedAt:
            currentState?.lastFetchedAt ??
            null,

        /* Operations */

        getMethod,

        getPickupPoint,

        refresh,

        retry:
            refresh,

        refreshDeliveryOptions:
            refresh,
    }
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default useDeliveryMethods