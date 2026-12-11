import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    getCart,
    getCartServiceStatus,
} from '../services/cart.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

/* =========================================================
   SUE — CART SYNCHRONIZATION HOOK
   ========================================================= */

const SERVICE_STATUS = getCartServiceStatus()

export const CART_SYNC_STATUS = Object.freeze({
    LOCAL: 'local',
    DISABLED: 'disabled',
    INITIALIZING: 'initializing',
    LOADING: 'loading',
    SYNCHRONIZED: 'synchronized',
    STALE: 'stale',
    ERROR: 'error',
})

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function normalizeIdentifier(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const identifier = String(value).trim()

    return /^[A-Za-z0-9_-]{1,128}$/.test(
        identifier
    )
        ? identifier
        : ''
}

function normalizeText(value) {
    return typeof value === 'string'
        ? value.trim()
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
   SYNCHRONIZATION ERROR
   ========================================================= */

export class CartSynchronizationError extends Error {
    constructor(
        message,
        code = 'CART_SYNCHRONIZATION_ERROR'
    ) {
        super(message)

        this.name = 'CartSynchronizationError'

        this.code = code
    }
}

/* =========================================================
   ERROR MESSAGES
   ========================================================= */

export function getCartSynchronizationErrorMessage(
    error
) {
    const code = normalizeText(
        error?.code
    ).toUpperCase()

    switch (code) {
        case 'CART_OWNER_MISMATCH':
            return 'The shopping bag could not be associated with your current session.'

        case 'INVALID_SERVER_CART':
            return 'The server returned incomplete shopping bag information.'

        case 'CART_EXPIRED':
            return 'Your shopping bag has expired. Please refresh it.'

        case 'CART_SERVER_SYNC_DISABLED':
            return 'Server cart synchronization is currently disabled.'

        case 'MOCK_CART_SERVER_DISABLED':
            return 'Your shopping bag is currently using local storage.'

        case 'CART_DISABLED':
            return 'The shopping bag is currently unavailable.'

        default:
            break
    }

    switch (Number(error?.status)) {
        case 401:
            return 'Your session has expired. Please sign in again.'

        case 403:
            return 'Your current session cannot access this shopping bag.'

        case 404:
            return 'Your server shopping bag could not be found.'

        case 409:
            return 'Your shopping bag has changed. Please refresh it.'

        case 429:
            return 'Too many requests. Please try again shortly.'

        default:
            return 'Unable to synchronize your shopping bag. Please try again.'
    }
}

/* =========================================================
   SERVER CART VALIDATION
   ========================================================= */

export function validateServerCart(
    cart,
    {
        customerId = '',
        isAuthenticated = false,
    } = {}
) {
    if (
        !isObject(cart) ||
        !Array.isArray(cart.items) ||
        !isObject(cart.totals) ||
        cart.isMock === true
    ) {
        throw new CartSynchronizationError(
            'Invalid server cart response.',
            'INVALID_SERVER_CART'
        )
    }

    const cartId = normalizeIdentifier(
        cart.id
    )

    if (!cartId) {
        throw new CartSynchronizationError(
            'The server cart identifier is missing.',
            'INVALID_SERVER_CART'
        )
    }

    const ownerId = normalizeIdentifier(
        cart.customerId
    )

    const expectedCustomerId =
        normalizeIdentifier(customerId)

    if (isAuthenticated) {
        if (
            !expectedCustomerId ||
            !ownerId ||
            ownerId !== expectedCustomerId ||
            cart.isGuest !== false
        ) {
            throw new CartSynchronizationError(
                'Cart ownership does not match the current session.',
                'CART_OWNER_MISMATCH'
            )
        }
    } else {
        if (
            cart.customerId != null ||
            cart.isGuest !== true
        ) {
            throw new CartSynchronizationError(
                'The server cart does not match the guest session.',
                'CART_OWNER_MISMATCH'
            )
        }
    }

    const currency = normalizeText(
        cart.currency
    ).toUpperCase()

    if (
        !/^[A-Z]{3}$/.test(currency) ||
        cart.totals.currency !== currency
    ) {
        throw new CartSynchronizationError(
            'The server cart currency is invalid.',
            'INVALID_SERVER_CART'
        )
    }

    const seenItems = new Set()

    for (const item of cart.items) {
        const itemId = normalizeIdentifier(
            item?.id
        )

        const bookId = normalizeIdentifier(
            item?.bookId
        )

        if (
            !itemId ||
            !bookId ||
            seenItems.has(itemId) ||
            !Number.isInteger(item.quantity) ||
            item.quantity < 1 ||
            item.currency !== currency
        ) {
            throw new CartSynchronizationError(
                'The server returned inconsistent cart items.',
                'INVALID_SERVER_CART'
            )
        }

        seenItems.add(itemId)
    }

    const status = normalizeText(
        cart.status
    ).toLowerCase()

    if (status === 'expired') {
        throw new CartSynchronizationError(
            'The shopping bag has expired.',
            'CART_EXPIRED'
        )
    }

    if (status !== 'active') {
        throw new CartSynchronizationError(
            'The shopping bag is not active.',
            'INVALID_SERVER_CART'
        )
    }

    if (cart.expiresAt != null) {
        const expiration = Date.parse(
            cart.expiresAt
        )

        if (!Number.isFinite(expiration)) {
            throw new CartSynchronizationError(
                'The shopping bag expiration is invalid.',
                'INVALID_SERVER_CART'
            )
        }

        if (expiration <= Date.now()) {
            throw new CartSynchronizationError(
                'The shopping bag has expired.',
                'CART_EXPIRED'
            )
        }
    }

    return {
        ...cart,

        id: cartId,

        customerId: ownerId || null,

        currency,
    }
}

/* =========================================================
   INITIAL SYNCHRONIZATION STATE
   ========================================================= */

function createInitialState() {
    return {
        requestKey: null,

        cart: null,

        status: CART_SYNC_STATUS.INITIALIZING,

        error: null,

        lastSynchronizedAt: null,
    }
}

/* =========================================================
   CART SYNCHRONIZATION HOOK
   ========================================================= */

/**
 * Retrieves and validates a server shopping cart.
 *
 * The hook does not automatically replace local cart items,
 * merge guest carts, submit orders or initiate payments.
 *
 * CartContext remains responsible for deciding how a
 * validated server cart is adopted.
 */

export function useCartSynchronization({
    enabled = false,

    auth = null,

    sessionKey = '',

    allowGuest = false,

    refreshOnFocus = true,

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
       SERVICE CONFIGURATION
       ===================================================== */

    const cartEnabled =
        SERVICE_STATUS.cartEnabled === true

    const serverModeEnabled =
        SERVICE_STATUS.serverModeEnabled === true &&
        SERVICE_STATUS.serverSyncEnabled === true &&
        SERVICE_STATUS.usesMockData === false

    /* =====================================================
       AUTHENTICATION STATE
       ===================================================== */

    const authInitializing =
        auth?.isInitializing === true ||
        auth?.isInitialized !== true

    const authAvailable =
        auth?.authAvailable === true &&
        auth?.isMock === false

    const isAuthenticated =
        authAvailable &&
        auth?.isAuthenticated === true &&
        auth?.status === 'authenticated' &&
        auth?.requiresEmailVerification !== true

    const customerId = normalizeIdentifier(
        auth?.customer?.id ??
        auth?.customer?.publicId
    )

    const isGuest =
        authAvailable &&
        auth?.isGuest === true &&
        auth?.isAuthenticated === false &&
        auth?.requiresEmailVerification !== true

    const identity =
        isAuthenticated && customerId
            ? `customer:${customerId}`
            : isGuest && allowGuest
                ? 'guest'
                : ''

    /*
     * sessionKey must be a non-secret session generation
     * identifier supplied by the parent.
     *
     * Never use an authentication token or session cookie
     * as this identifier.
     */

    const resolvedSessionKey =
        normalizeIdentifier(sessionKey)

    /* =====================================================
       SYNCHRONIZATION ELIGIBILITY
       ===================================================== */

    const canSynchronize =
        enabled === true &&
        cartEnabled &&
        serverModeEnabled &&
        !authInitializing &&
        Boolean(identity) &&
        Boolean(resolvedSessionKey)

    const requestKey = JSON.stringify([
        identity,
        resolvedSessionKey,
        canSynchronize,
        requestVersion,
    ])

    /* =====================================================
       REFRESH OPERATION
       ===================================================== */

    const refresh = useCallback(() => {
        if (!canSynchronize) {
            return false
        }

        setRequestVersion(
            (previous) => previous + 1
        )

        return true
    }, [canSynchronize])

    /* =====================================================
       SERVER CART RETRIEVAL
       ===================================================== */

    useEffect(() => {
        if (!canSynchronize) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function synchronize() {
            try {
                const response = await getCart({
                    signal: controller.signal,

                    headers: {
                        'Cache-Control': 'no-cache',
                    },
                })

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                const cart = validateServerCart(
                    response,
                    {
                        customerId,

                        isAuthenticated,
                    }
                )

                setState({
                    requestKey,

                    cart,

                    status:
                        CART_SYNC_STATUS.SYNCHRONIZED,

                    error: null,

                    lastSynchronizedAt:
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

                    cart: null,

                    status:
                        CART_SYNC_STATUS.ERROR,

                    error,

                    lastSynchronizedAt: null,
                })
            }
        }

        void synchronize()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        canSynchronize,
        requestKey,
        customerId,
        isAuthenticated,
    ])

    /* =====================================================
       WINDOW FOCUS SYNCHRONIZATION
       ===================================================== */

    useEffect(() => {
        if (
            !canSynchronize ||
            !refreshOnFocus ||
            typeof window === 'undefined'
        ) {
            return undefined
        }

        function handleFocus() {
            refresh()
        }

        window.addEventListener(
            'focus',
            handleFocus
        )

        return () => {
            window.removeEventListener(
                'focus',
                handleFocus
            )
        }
    }, [
        canSynchronize,
        refreshOnFocus,
        refresh,
    ])

    /* =====================================================
       NETWORK RECONNECTION
       ===================================================== */

    useEffect(() => {
        if (
            !canSynchronize ||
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
        canSynchronize,
        refreshOnReconnect,
        refresh,
    ])

    /* =====================================================
       CURRENT REQUEST STATE

       Never expose a cart belonging to an older request
       or a previous authentication session.
       ===================================================== */

    const currentState =
        canSynchronize &&
        state.requestKey === requestKey
            ? state
            : null

    const serverCart =
        currentState?.cart ?? null

    const error =
        currentState?.error ?? null

    /* =====================================================
       CART EXPIRATION
       ===================================================== */

    const expiresAt =
        serverCart?.expiresAt ?? null

    useEffect(() => {
        if (
            !canSynchronize ||
            !expiresAt
        ) {
            return undefined
        }

        const expiration =
            Date.parse(expiresAt)

        if (!Number.isFinite(expiration)) {
            return undefined
        }

        let timeoutId

        function scheduleExpiration() {
            const remaining =
                expiration - Date.now()

            if (remaining <= 0) {
                setState((previous) => {
                    if (
                        previous.requestKey !==
                        requestKey
                    ) {
                        return previous
                    }

                    return {
                        ...previous,

                        cart: null,

                        status:
                            CART_SYNC_STATUS.STALE,

                        error:
                            new CartSynchronizationError(
                                'The shopping bag has expired.',
                                'CART_EXPIRED'
                            ),
                    }
                })

                return
            }

            timeoutId = setTimeout(
                scheduleExpiration,
                Math.min(
                    remaining,
                    2147483647
                )
            )
        }

        scheduleExpiration()

        return () => {
            clearTimeout(timeoutId)
        }
    }, [
        canSynchronize,
        expiresAt,
        requestKey,
    ])

    /* =====================================================
       DERIVED SYNCHRONIZATION STATUS
       ===================================================== */

    const status = !cartEnabled
        ? CART_SYNC_STATUS.DISABLED
        : !enabled || !serverModeEnabled
            ? CART_SYNC_STATUS.LOCAL
            : authInitializing
                ? CART_SYNC_STATUS.INITIALIZING
                : !canSynchronize
                    ? CART_SYNC_STATUS.DISABLED
                    : currentState?.status ??
                      CART_SYNC_STATUS.LOADING

    const isSynchronizing =
        status === CART_SYNC_STATUS.LOADING

    const isInitializing =
        status === CART_SYNC_STATUS.INITIALIZING

    const isSynchronized =
        status === CART_SYNC_STATUS.SYNCHRONIZED &&
        Boolean(serverCart?.id)

    const isServerConnected =
        canSynchronize &&
        isSynchronized

    const hasServerCart =
        Boolean(serverCart?.id)

    const hasError =
        Boolean(error)

    const isLocalMode =
        status === CART_SYNC_STATUS.LOCAL

    /* =====================================================
       SERVER CART METADATA
       ===================================================== */

    const cartId =
        serverCart?.id ?? null

    const cartVersion =
        serverCart?.version ?? null

    const serverItems =
        serverCart?.items ?? null

    const serverTotals =
        serverCart?.totals ?? null

    const serverCoupon =
        serverCart?.coupon ?? null

    const lastSynchronizedAt =
        currentState?.lastSynchronizedAt ??
        null

    /* =====================================================
       PUBLIC HOOK VALUE
       ===================================================== */

    return useMemo(
        () => ({
            /* Configuration */

            enabled:
                enabled === true,

            cartEnabled,

            serverModeEnabled,

            canSynchronize,

            serviceStatus:
                SERVICE_STATUS,

            /* Authentication */

            isAuthenticated,

            isGuest,

            customerId:
                isAuthenticated
                    ? customerId
                    : null,

            /* Server cart */

            cart: serverCart,

            serverCart,

            cartId,

            cartVersion,

            serverItems,

            serverTotals,

            serverCoupon,

            expiresAt,

            /* Synchronization status */

            status,

            isInitializing,

            isSynchronizing,

            isSynchronized,

            isServerConnected,

            hasServerCart,

            isLocalMode,

            hasError,

            error,

            errorMessage: error
                ? getCartSynchronizationErrorMessage(
                    error
                )
                : '',

            lastSynchronizedAt,

            /* Operations */

            refresh,

            synchronize: refresh,

            retry: refresh,
        }),
        [
            enabled,
            cartEnabled,
            serverModeEnabled,
            canSynchronize,
            isAuthenticated,
            isGuest,
            customerId,
            serverCart,
            cartId,
            cartVersion,
            serverItems,
            serverTotals,
            serverCoupon,
            expiresAt,
            status,
            isInitializing,
            isSynchronizing,
            isSynchronized,
            isServerConnected,
            hasServerCart,
            isLocalMode,
            hasError,
            error,
            lastSynchronizedAt,
            refresh,
        ]
    )
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default useCartSynchronization