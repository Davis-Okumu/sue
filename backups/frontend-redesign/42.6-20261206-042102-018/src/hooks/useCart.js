import {
    useContext,
    useMemo,
} from 'react'

import {
    CartContext,
} from '../context/CartContext.jsx'

/* =========================================================
   SUE — GLOBAL SHOPPING CART HOOKS
   ========================================================= */

/**
 * Access the global shopping cart.
 *
 * Must be used inside a CartProvider.
 */

export function useCart() {
    const context = useContext(CartContext)

    if (context === null || context === undefined) {
        throw new Error(
            'useCart must be used within a CartProvider.'
        )
    }

    return context
}

/* =========================================================
   OPTIONAL CART ACCESS
   ========================================================= */

/**
 * Access the shopping cart without throwing an error
 * when the CartProvider is unavailable.
 */

export function useOptionalCart() {
    return useContext(CartContext) ?? null
}

/* =========================================================
   CART COUNTERS
   ========================================================= */

/**
 * Access shopping cart counters.
 *
 * Used by the header, navigation, shopping bag badges
 * and other storefront components.
 */

export function useCartCount() {
    const {
        itemCount,
        uniqueItemCount,
        isEmpty,
        cartEnabled,
    } = useCart()

    return useMemo(
        () => ({
            itemCount,

            cartCount:
                itemCount,

            totalItems:
                itemCount,

            uniqueItemCount,

            isEmpty,

            cartEnabled,
        }),
        [
            itemCount,
            uniqueItemCount,
            isEmpty,
            cartEnabled,
        ]
    )
}

/* =========================================================
   CART TOTALS
   ========================================================= */

/**
 * Access the currently displayed shopping cart totals.
 *
 * Local totals are estimates and must not be treated
 * as authoritative checkout prices.
 */

export function useCartTotals() {
    const {
        totals,
    } = useCart()

    return totals
}

/* =========================================================
   CART PRICING
   ========================================================= */

/**
 * Access local pricing information and its validation
 * requirements.
 *
 * Server totals remain separate from local cart totals.
 */

export function useCartPricing() {
    const {
        totals,
        currency,
        subtotal,
        originalSubtotal,
        savings,
        couponDiscount,
        discountTotal,
        shippingFee,
        taxTotal,
        estimatedTotal,
        total,
        pricingSource,
        requiresServerValidation,
        serverTotals,
        canServerCheckout,
    } = useCart()

    return useMemo(
        () => ({
            totals,

            currency,

            subtotal,

            originalSubtotal,

            savings,

            couponDiscount,

            discountTotal,

            shippingFee,

            taxTotal,

            estimatedTotal,

            total,

            pricingSource,

            requiresServerValidation,

            serverTotals,

            isEstimated:
                pricingSource !== 'server',

            isAuthoritative:
                pricingSource === 'server' &&
                canServerCheckout === true,
        }),
        [
            totals,
            currency,
            subtotal,
            originalSubtotal,
            savings,
            couponDiscount,
            discountTotal,
            shippingFee,
            taxTotal,
            estimatedTotal,
            total,
            pricingSource,
            requiresServerValidation,
            serverTotals,
            canServerCheckout,
        ]
    )
}

/* =========================================================
   CART ITEMS
   ========================================================= */

/**
 * Access cart items, item counters and lookup operations.
 */

export function useCartItems() {
    const {
        items,
        getCartItem,
        isInCart,
        getItemQuantity,
        isEmpty,
        itemCount,
        uniqueItemCount,
        hasUnavailableItems,
        hasInvalidQuantities,
        cartEnabled,
    } = useCart()

    return useMemo(
        () => ({
            items,

            cartItems:
                items,

            getCartItem,

            getItem:
                getCartItem,

            isInCart,

            getItemQuantity,

            isEmpty,

            itemCount,

            uniqueItemCount,

            hasUnavailableItems,

            hasInvalidQuantities,

            cartEnabled,
        }),
        [
            items,
            getCartItem,
            isInCart,
            getItemQuantity,
            isEmpty,
            itemCount,
            uniqueItemCount,
            hasUnavailableItems,
            hasInvalidQuantities,
            cartEnabled,
        ]
    )
}

/* =========================================================
   INDIVIDUAL CART ITEM
   ========================================================= */

/**
 * Access a specific shopping cart item and its controls.
 *
 * @param {string|number|Object} identifier
 */

export function useCartItem(identifier) {
    const {
        items,
        getCartItem,
        updateQuantity,
        increaseQuantity,
        decreaseQuantity,
        removeFromCart,
        cartEnabled,
        isLoading,
    } = useCart()

    const item =
        getCartItem(identifier)

    const resolvedIdentifier =
        item?.id ?? identifier

    const exists =
        Boolean(item)

    const quantity =
        item?.quantity ?? 0

    const maximumQuantity =
        item?.maximumQuantity ??
        items.find(
            (entry) =>
                entry.id === item?.id
        )?.maximumQuantity ??
        0

    const isAvailable =
        item?.isAvailable ??
        item?.inStock ??
        false

    const hasInvalidQuantity =
        exists &&
        (
            !Number.isInteger(quantity) ||
            quantity < 1 ||
            quantity > maximumQuantity
        )

    const canIncrease =
        cartEnabled === true &&
        !isLoading &&
        exists &&
        isAvailable === true &&
        !hasInvalidQuantity &&
        quantity < maximumQuantity

    const canDecrease =
        cartEnabled === true &&
        !isLoading &&
        exists &&
        quantity > 1

    const canRemove =
        exists &&
        !isLoading

    return useMemo(
        () => ({
            item,

            exists,

            isInCart:
                exists,

            quantity,

            maximumQuantity,

            isAvailable,

            hasInvalidQuantity,

            isLoading,

            cartEnabled,

            canIncrease,

            canDecrease,

            canRemove,

            price:
                item?.price ?? null,

            unitPrice:
                item?.unitPrice ??
                item?.price ??
                null,

            originalPrice:
                item?.originalPrice ??
                null,

            lineSubtotal:
                item?.lineSubtotal ??
                null,

            lineTotal:
                item?.lineTotal ??
                null,

            lineSavings:
                item?.lineSavings ??
                0,

            currency:
                item?.currency ??
                null,

            stockQuantity:
                item?.stockQuantity ??
                null,

            setQuantity: (nextQuantity) =>
                updateQuantity(
                    resolvedIdentifier,
                    nextQuantity
                ),

            increase: () =>
                increaseQuantity(
                    resolvedIdentifier
                ),

            decrease: () =>
                decreaseQuantity(
                    resolvedIdentifier
                ),

            remove: () =>
                removeFromCart(
                    resolvedIdentifier
                ),
        }),
        [
            item,
            exists,
            quantity,
            maximumQuantity,
            isAvailable,
            hasInvalidQuantity,
            isLoading,
            cartEnabled,
            canIncrease,
            canDecrease,
            canRemove,
            resolvedIdentifier,
            updateQuantity,
            increaseQuantity,
            decreaseQuantity,
            removeFromCart,
        ]
    )
}

/* =========================================================
   CART ACTIONS
   ========================================================= */

/**
 * Access shopping cart mutation operations.
 *
 * These operations currently modify the local cart.
 * They do not directly mutate the server cart.
 */

export function useCartActions() {
    const {
        addToCart,
        updateQuantity,
        removeFromCart,
        increaseQuantity,
        decreaseQuantity,
        clearCart,
        replaceCart,
        refreshServerCart,
        clearError,
        cartEnabled,
        isLoading,
    } = useCart()

    return useMemo(
        () => ({
            addToCart,

            addItem:
                addToCart,

            updateQuantity,

            updateItemQuantity:
                updateQuantity,

            removeFromCart,

            removeItem:
                removeFromCart,

            increaseQuantity,

            decreaseQuantity,

            clearCart,

            replaceCart,

            refreshServerCart,

            synchronizeCart:
                refreshServerCart,

            retrySynchronization:
                refreshServerCart,

            clearError,

            cartEnabled,

            isLoading,
        }),
        [
            addToCart,
            updateQuantity,
            removeFromCart,
            increaseQuantity,
            decreaseQuantity,
            clearCart,
            replaceCart,
            refreshServerCart,
            clearError,
            cartEnabled,
            isLoading,
        ]
    )
}

/* =========================================================
   CART DRAWER
   ========================================================= */

/**
 * Access shopping cart drawer state and controls.
 */

export function useCartDrawer() {
    const {
        isDrawerOpen,
        openCart,
        closeCart,
        toggleCart,
        itemCount,
        isEmpty,
        cartEnabled,
    } = useCart()

    return useMemo(
        () => ({
            isOpen:
                isDrawerOpen,

            isDrawerOpen,

            isCartOpen:
                isDrawerOpen,

            itemCount,

            isEmpty,

            cartEnabled,

            open:
                openCart,

            close:
                closeCart,

            toggle:
                toggleCart,

            openCart,

            closeCart,

            toggleCart,

            openCartDrawer:
                openCart,

            closeCartDrawer:
                closeCart,

            toggleCartDrawer:
                toggleCart,
        }),
        [
            isDrawerOpen,
            itemCount,
            isEmpty,
            cartEnabled,
            openCart,
            closeCart,
            toggleCart,
        ]
    )
}

/* =========================================================
   CART STATUS
   ========================================================= */

/**
 * Access local cart availability, loading state,
 * errors and synchronization information.
 */

export function useCartStatus() {
    const {
        cartEnabled,
        isLoading,
        isEmpty,
        canCheckout,
        canServerCheckout,
        requiresServerValidation,
        error,
        clearError,
        hasUnavailableItems,
        hasInvalidQuantities,
        storageMode,
        pricingSource,
        isLocalMode,
        isServerConnected,
        isServerPreviewConnected,
        serverModeEnabled,
        synchronizationStatus,
        isSynchronizing,
        synchronizationError,
        hasSynchronizationError,
        lastSynchronizedAt,
        updatedAt,
    } = useCart()

    return useMemo(
        () => ({
            cartEnabled,

            isLoading,

            isEmpty,

            canCheckout,

            canServerCheckout,

            requiresServerValidation,

            error,

            hasError:
                Boolean(error),

            clearError,

            hasUnavailableItems,

            hasInvalidQuantities,

            storageMode,

            pricingSource,

            isLocalMode,

            isServerConnected,

            isServerPreviewConnected,

            serverModeEnabled,

            synchronizationStatus,

            isSynchronizing,

            synchronizationError,

            hasSynchronizationError,

            lastSynchronizedAt,

            updatedAt,

            requiresAttention:
                Boolean(error) ||
                hasUnavailableItems === true ||
                hasInvalidQuantities === true ||
                hasSynchronizationError === true,
        }),
        [
            cartEnabled,
            isLoading,
            isEmpty,
            canCheckout,
            canServerCheckout,
            requiresServerValidation,
            error,
            clearError,
            hasUnavailableItems,
            hasInvalidQuantities,
            storageMode,
            pricingSource,
            isLocalMode,
            isServerConnected,
            isServerPreviewConnected,
            serverModeEnabled,
            synchronizationStatus,
            isSynchronizing,
            synchronizationError,
            hasSynchronizationError,
            lastSynchronizedAt,
            updatedAt,
        ]
    )
}

/* =========================================================
   CART SYNCHRONIZATION STATUS
   ========================================================= */

/**
 * Access synchronization information without directly
 * invoking the synchronization hook again.
 *
 * CartProvider owns the synchronization lifecycle.
 */

export function useCartSync() {
    const {
        cartEnabled,
        serverModeEnabled,
        storageMode,
        isLocalMode,
        isServerConnected,
        isServerPreviewConnected,
        synchronizationStatus,
        isSynchronizing,
        synchronizationError,
        hasSynchronizationError,
        lastSynchronizedAt,
        serverCartExpiresAt,
        refreshServerCart,
    } = useCart()

    return useMemo(
        () => ({
            cartEnabled,

            serverModeEnabled,

            storageMode,

            isLocalMode,

            isServerConnected,

            isServerPreviewConnected,

            status:
                synchronizationStatus,

            synchronizationStatus,

            isSynchronizing,

            isSynchronized:
                isServerConnected === true &&
                synchronizationStatus ===
                'synchronized',

            isPreviewSynchronized:
                isServerPreviewConnected === true &&
                synchronizationStatus ===
                'synchronized',

            isInitializing:
                synchronizationStatus ===
                'initializing',

            isStale:
                synchronizationStatus ===
                'stale',

            isDisabled:
                synchronizationStatus ===
                'disabled',

            error:
                synchronizationError,

            hasError:
                hasSynchronizationError === true,

            lastSynchronizedAt,

            expiresAt:
                serverCartExpiresAt,

            refresh:
                refreshServerCart,

            synchronize:
                refreshServerCart,

            retry:
                refreshServerCart,
        }),
        [
            cartEnabled,
            serverModeEnabled,
            storageMode,
            isLocalMode,
            isServerConnected,
            isServerPreviewConnected,
            synchronizationStatus,
            isSynchronizing,
            synchronizationError,
            hasSynchronizationError,
            lastSynchronizedAt,
            serverCartExpiresAt,
            refreshServerCart,
        ]
    )
}

/* =========================================================
   SERVER CART ACCESS
   ========================================================= */

/**
 * Access the separately maintained server cart preview.
 *
 * A server preview must not be used as the authoritative
 * shopping cart until the provider explicitly enables
 * authoritative server cart operations.
 */

export function useServerCart() {
    const {
        serverCart,
        serverCartId,
        serverCartVersion,
        serverTotals,
        serverCoupon,
        serverCartExpiresAt,
        serverModeEnabled,
        isServerConnected,
        isServerPreviewConnected,
        synchronizationStatus,
        isSynchronizing,
        synchronizationError,
        lastSynchronizedAt,
        refreshServerCart,
        canServerCheckout,
    } = useCart()

    const hasServerCart =
        Boolean(serverCart?.id) &&
        Boolean(serverCartId)

    const isAuthoritative =
        hasServerCart &&
        isServerConnected === true &&
        canServerCheckout === true

    return useMemo(
        () => ({
            cart:
                serverCart,

            serverCart,

            cartId:
                serverCartId,

            cartVersion:
                serverCartVersion,

            items:
                serverCart?.items ??
                null,

            totals:
                serverTotals,

            coupon:
                serverCoupon,

            currency:
                serverCart?.currency ??
                null,

            expiresAt:
                serverCartExpiresAt,

            hasServerCart,

            serverModeEnabled,

            isServerConnected,

            isServerPreviewConnected,

            isPreview:
                hasServerCart &&
                !isAuthoritative,

            isAuthoritative,

            canCheckout:
                isAuthoritative,

            status:
                synchronizationStatus,

            isLoading:
                isSynchronizing,

            error:
                synchronizationError,

            lastSynchronizedAt,

            refresh:
                refreshServerCart,
        }),
        [
            serverCart,
            serverCartId,
            serverCartVersion,
            serverTotals,
            serverCoupon,
            serverCartExpiresAt,
            hasServerCart,
            serverModeEnabled,
            isServerConnected,
            isServerPreviewConnected,
            isAuthoritative,
            synchronizationStatus,
            isSynchronizing,
            synchronizationError,
            lastSynchronizedAt,
            refreshServerCart,
        ]
    )
}

/* =========================================================
   CHECKOUT CART
   ========================================================= */

/**
 * Access cart information required by the checkout.
 *
 * Local cart eligibility and authoritative server
 * checkout eligibility are deliberately separate.
 *
 * This hook does not create orders, request quotes
 * or initiate payments.
 */

export function useCheckoutCart() {
    const {
        cart,
        cartId,
        cartVersion,
        items,
        totals,
        currency,
        itemCount,
        uniqueItemCount,
        cartEnabled,
        isEmpty,
        isLoading,
        canCheckout,
        canServerCheckout,
        requiresServerValidation,
        hasUnavailableItems,
        hasInvalidQuantities,
        storageMode,
        pricingSource,
        isServerConnected,
        isSynchronizing,
        synchronizationStatus,
        synchronizationError,
        refreshServerCart,
    } = useCart()

    const hasItems =
        Array.isArray(items) &&
        items.length > 0

    const hasInvalidItems =
        hasUnavailableItems === true ||
        hasInvalidQuantities === true

    const hasAuthoritativeCart =
        isServerConnected === true &&
        Boolean(cartId) &&
        cart?.id === cartId &&
        pricingSource === 'server'

    const canEnterCheckout =
        cartEnabled === true &&
        hasItems &&
        !isEmpty &&
        !isLoading &&
        !hasInvalidItems &&
        canCheckout === true

    const canRequestQuote =
        canEnterCheckout &&
        hasAuthoritativeCart &&
        canServerCheckout === true &&
        !isSynchronizing &&
        synchronizationStatus ===
        'synchronized' &&
        !synchronizationError

    /*
     * Cart eligibility alone is insufficient to authorize
     * order submission.
     *
     * A valid server quote and completed checkout review
     * must be verified separately.
     */

    const canPlaceOrder =
        false

    return useMemo(
        () => ({
            cart,

            cartId:
                hasAuthoritativeCart
                    ? cartId
                    : null,

            cartVersion:
                hasAuthoritativeCart
                    ? cartVersion
                    : null,

            items,

            totals,

            currency,

            itemCount,

            uniqueItemCount,

            cartEnabled,

            hasItems,

            isEmpty,

            isLoading,

            hasInvalidItems,

            hasUnavailableItems,

            hasInvalidQuantities,

            hasAuthoritativeCart,

            canCheckout:
                canEnterCheckout,

            canEnterCheckout,

            canServerCheckout,

            canRequestQuote,

            canPlaceOrder,

            requiresServerValidation,

            storageMode,

            pricingSource,

            isEstimated:
                pricingSource !== 'server',

            isServerConnected,

            isSynchronizing,

            synchronizationStatus,

            synchronizationError,

            refreshServerCart,
        }),
        [
            cart,
            cartId,
            cartVersion,
            items,
            totals,
            currency,
            itemCount,
            uniqueItemCount,
            cartEnabled,
            hasItems,
            isEmpty,
            isLoading,
            hasInvalidItems,
            hasUnavailableItems,
            hasInvalidQuantities,
            hasAuthoritativeCart,
            canEnterCheckout,
            canServerCheckout,
            canRequestQuote,
            canPlaceOrder,
            requiresServerValidation,
            storageMode,
            pricingSource,
            isServerConnected,
            isSynchronizing,
            synchronizationStatus,
            synchronizationError,
            refreshServerCart,
        ]
    )
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default useCart