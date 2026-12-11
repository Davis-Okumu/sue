import {
    createContext,
    useCallback,
    useEffect,
    useMemo,
    useReducer,
    useRef,
} from 'react'

import { useOptionalAuth } from '../hooks/useAuth.js'

import {
    useCartSynchronization,
} from '../hooks/useCartSynchronization.js'

/* =========================================================
   SUE — GLOBAL SHOPPING CART CONTEXT
   ========================================================= */

const CART_STORAGE_KEY = 'sue_shopping_cart'
const CART_STORAGE_VERSION = 1
const DEFAULT_CURRENCY = 'KES'
const MAX_ITEM_QUANTITY = 99
const MAX_CART_ITEMS = 100

/* =========================================================
   CART CONTEXT
   ========================================================= */

export const CartContext = createContext(null)

/* =========================================================
   CART ACTIONS
   ========================================================= */

const CART_ACTIONS = Object.freeze({
    ADD_ITEM: 'ADD_ITEM',
    UPDATE_QUANTITY: 'UPDATE_QUANTITY',
    REMOVE_ITEM: 'REMOVE_ITEM',
    CLEAR_CART: 'CLEAR_CART',
    REPLACE_CART: 'REPLACE_CART',
    OPEN_DRAWER: 'OPEN_DRAWER',
    CLOSE_DRAWER: 'CLOSE_DRAWER',
    TOGGLE_DRAWER: 'TOGGLE_DRAWER',
    SET_LOADING: 'SET_LOADING',
    SET_ERROR: 'SET_ERROR',
    CLEAR_ERROR: 'CLEAR_ERROR',
})

/* =========================================================
   CART ERROR
   ========================================================= */

export class CartError extends Error {
    constructor(
        message,
        code = 'CART_ERROR',
        details = null
    ) {
        super(message)

        this.name = 'CartError'
        this.code = code
        this.details = details
    }
}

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

    return String(value).trim()
}

function normalizeNumber(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return null
    }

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

    const number = Number(value)

    return Number.isFinite(number) &&
        number >= 0
        ? number
        : null
}

function normalizeQuantity(value) {
    const quantity = normalizeNumber(value)

    if (
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > MAX_ITEM_QUANTITY
    ) {
        throw new CartError(
            `Quantity must be between 1 and ${MAX_ITEM_QUANTITY}.`,
            'INVALID_QUANTITY'
        )
    }

    return quantity
}

function normalizeBoolean(value) {
    return (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    )
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : DEFAULT_CURRENCY
}

function roundMoney(value) {
    return Math.round(
        (value + Number.EPSILON) * 100
    ) / 100
}

function getDisplayName(value) {
    if (typeof value === 'string') {
        return value.trim()
    }

    return normalizeText(
        value?.name ??
        value?.title ??
        value?.label
    )
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

/* =========================================================
   IMAGE NORMALIZATION
   ========================================================= */

function normalizeImage(value) {
    const source = normalizeText(
        typeof value === 'string'
            ? value
            : value?.url ??
            value?.src ??
            value?.imageUrl ??
            value?.image_url
    )

    if (!source) {
        return ''
    }

    if (
        source.startsWith('/') &&
        !source.startsWith('//') &&
        !source.includes('\\')
    ) {
        return source
    }

    try {
        const url = new URL(source)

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

/* =========================================================
   BOOK AND CART ITEM IDENTIFIERS
   ========================================================= */

function getBookIdentifier(book) {
    return normalizeIdentifier(
        book?.bookId ??
        book?.book_id ??
        book?.id ??
        book?.publicId ??
        book?.public_id ??
        book?.slug
    )
}

function getCartItemIdentifier(item) {
    if (
        typeof item === 'string' ||
        typeof item === 'number'
    ) {
        return normalizeIdentifier(item)
    }

    return normalizeIdentifier(
        item?.cartItemId ??
        item?.cart_item_id ??
        item?.id ??
        item?.bookId ??
        item?.book_id
    )
}

function matchesCartItem(item, identifier) {
    const resolvedIdentifier =
        getCartItemIdentifier(identifier)

    if (!resolvedIdentifier) {
        return false
    }

    return (
        normalizeIdentifier(item?.id) ===
        resolvedIdentifier ||

        normalizeIdentifier(item?.cartItemId) ===
        resolvedIdentifier ||

        normalizeIdentifier(item?.bookId) ===
        resolvedIdentifier ||

        normalizeIdentifier(item?.slug) ===
        resolvedIdentifier
    )
}

/* =========================================================
   STOCK VALIDATION
   ========================================================= */

function getStockQuantity(book) {
    const quantity = normalizeNumber(
        book?.stockQuantity ??
        book?.stock_quantity ??
        book?.availableQuantity ??
        book?.available_quantity ??
        book?.stock
    )

    return quantity === null
        ? null
        : Math.floor(quantity)
}

function isBookAvailable(book) {
    const status = normalizeText(
        book?.status
    ).toLowerCase()

    const unavailableStatuses = [
        'draft',
        'archived',
        'inactive',
        'deleted',
        'unavailable',
        'sold_out',
        'out_of_stock',
    ]

    if (
        unavailableStatuses.includes(status)
    ) {
        return false
    }

    const stockQuantity =
        getStockQuantity(book)

    if (
        stockQuantity !== null &&
        stockQuantity < 1
    ) {
        return false
    }

    const availability =
        book?.inStock ??
        book?.in_stock ??
        book?.isAvailable ??
        book?.is_available

    if (availability != null) {
        return normalizeBoolean(
            availability
        )
    }

    return (
        stockQuantity !== null &&
        stockQuantity > 0
    )
}

function getMaximumQuantity(item) {
    const stockQuantity =
        getStockQuantity(item)

    const configuredMaximum =
        normalizeNumber(
            item?.maximumQuantity ??
            item?.maximum_quantity
        )

    return Math.max(
        0,
        Math.floor(
            Math.min(
                MAX_ITEM_QUANTITY,

                stockQuantity ??
                MAX_ITEM_QUANTITY,

                configuredMaximum ??
                MAX_ITEM_QUANTITY
            )
        )
    )
}

function validateStock(item, quantity) {
    if (!isBookAvailable(item)) {
        throw new CartError(
            'This book is currently unavailable.',
            'BOOK_UNAVAILABLE'
        )
    }

    const maximum =
        getMaximumQuantity(item)

    if (quantity > maximum) {
        throw new CartError(
            `Only ${maximum} copies can currently be added.`,
            'INSUFFICIENT_STOCK',
            {
                requestedQuantity:
                    quantity,

                availableQuantity:
                    maximum,
            }
        )
    }
}

/* =========================================================
   CART ITEM CREATION
   ========================================================= */

function createCartItem(
    book,
    quantity = 1
) {
    if (!isObject(book)) {
        throw new CartError(
            'Invalid book information.',
            'INVALID_BOOK'
        )
    }

    const bookId =
        getBookIdentifier(book)

    const title = normalizeText(
        book.title ??
        book.name
    )

    const price = normalizeNumber(
        book.price ??
        book.unitPrice ??
        book.unit_price ??
        book.salePrice ??
        book.sale_price
    )

    const originalPrice = normalizeNumber(
        book.originalPrice ??
        book.original_price ??
        book.compareAtPrice ??
        book.compare_at_price
    )

    if (!bookId || !title) {
        throw new CartError(
            'The book information is incomplete.',
            'INVALID_BOOK'
        )
    }

    if (price === null) {
        throw new CartError(
            'The price of this book is unavailable.',
            'INVALID_PRICE'
        )
    }

    const resolvedQuantity =
        normalizeQuantity(quantity)

    validateStock(
        book,
        resolvedQuantity
    )

    const image = normalizeImage(
        book.coverImage ??
        book.cover_image ??
        book.image ??
        book.imageUrl ??
        book.images?.[0]
    )

    const timestamp =
        new Date().toISOString()

    return {
        id: bookId,

        cartItemId: bookId,

        bookId,

        slug: normalizeText(
            book.slug
        ),

        title,

        author: getDisplayName(
            book.author
        ),

        category: getDisplayName(
            book.category
        ),

        format: getDisplayName(
            book.format
        ),

        language: getDisplayName(
            book.language
        ),

        sku: normalizeText(
            book.sku
        ),

        isbn: normalizeText(
            book.isbn
        ),

        image,

        coverImage: image,

        price:
            roundMoney(price),

        unitPrice:
            roundMoney(price),

        originalPrice:
            originalPrice !== null &&
                originalPrice > price
                ? roundMoney(originalPrice)
                : null,

        currency: normalizeCurrency(
            book.currency
        ),

        quantity:
            resolvedQuantity,

        stockQuantity:
            getStockQuantity(book),

        maximumQuantity:
            getMaximumQuantity(book),

        inStock:
            isBookAvailable(book),

        isAvailable:
            isBookAvailable(book),

        status:
            normalizeText(book.status) ||
            'active',

        addedAt:
            timestamp,

        updatedAt:
            timestamp,
    }
}

/* =========================================================
   STORED CART ITEM NORMALIZATION

   Existing unavailable items are retained so customers
   can review or remove them.
   ========================================================= */

function normalizeStoredCartItem(item) {
    if (!isObject(item)) {
        return null
    }

    const bookId =
        getBookIdentifier(item)

    const title = normalizeText(
        item.title ??
        item.name
    )

    const price = normalizeNumber(
        item.price ??
        item.unitPrice ??
        item.unit_price
    )

    const rawQuantity =
        normalizeNumber(item.quantity)

    if (
        !bookId ||
        !title ||
        price === null ||
        !Number.isInteger(rawQuantity) ||
        rawQuantity < 1
    ) {
        return null
    }

    const quantity = Math.min(
        rawQuantity,
        MAX_ITEM_QUANTITY
    )

    const originalPrice = normalizeNumber(
        item.originalPrice ??
        item.original_price
    )

    const image = normalizeImage(
        item.coverImage ??
        item.cover_image ??
        item.image
    )

    const timestamp =
        new Date().toISOString()

    return {
        id: bookId,

        cartItemId: bookId,

        bookId,

        slug: normalizeText(
            item.slug
        ),

        title,

        author: getDisplayName(
            item.author
        ),

        category: getDisplayName(
            item.category
        ),

        format: getDisplayName(
            item.format
        ),

        language: getDisplayName(
            item.language
        ),

        sku: normalizeText(
            item.sku
        ),

        isbn: normalizeText(
            item.isbn
        ),

        image,

        coverImage: image,

        price:
            roundMoney(price),

        unitPrice:
            roundMoney(price),

        originalPrice:
            originalPrice !== null &&
                originalPrice > price
                ? roundMoney(originalPrice)
                : null,

        currency: normalizeCurrency(
            item.currency
        ),

        quantity,

        stockQuantity:
            getStockQuantity(item),

        maximumQuantity:
            getMaximumQuantity(item),

        inStock:
            isBookAvailable(item),

        isAvailable:
            isBookAvailable(item),

        status:
            normalizeText(item.status) ||
            'active',

        addedAt:
            item.addedAt ??
            item.added_at ??
            timestamp,

        updatedAt:
            item.updatedAt ??
            item.updated_at ??
            timestamp,
    }
}

/* =========================================================
   CART COLLECTION NORMALIZATION
   ========================================================= */

function normalizeCartItems(items) {
    if (!Array.isArray(items)) {
        return []
    }

    const normalizedItems =
        new Map()

    let currency = null

    for (const rawItem of items) {
        const item =
            normalizeStoredCartItem(
                rawItem
            )

        if (!item) {
            continue
        }

        if (currency === null) {
            currency = item.currency
        }

        if (
            item.currency !== currency
        ) {
            continue
        }

        const existingItem =
            normalizedItems.get(
                item.bookId
            )

        if (existingItem) {
            normalizedItems.set(
                item.bookId,
                {
                    ...existingItem,

                    quantity: Math.min(
                        existingItem.quantity +
                        item.quantity,

                        MAX_ITEM_QUANTITY
                    ),
                }
            )

            continue
        }

        if (
            normalizedItems.size >=
            MAX_CART_ITEMS
        ) {
            continue
        }

        normalizedItems.set(
            item.bookId,
            item
        )
    }

    return Array.from(
        normalizedItems.values()
    )
}

/* =========================================================
   CART CURRENCY
   ========================================================= */

function getCartCurrency(items) {
    return normalizeCurrency(
        items?.[0]?.currency ??
        DEFAULT_CURRENCY
    )
}

function validateCartCurrency(
    items,
    item
) {
    if (!items.length) {
        return
    }

    const currency =
        getCartCurrency(items)

    if (item.currency !== currency) {
        throw new CartError(
            'Books with different currencies cannot be combined in the same shopping bag.',
            'CART_CURRENCY_MISMATCH',
            {
                cartCurrency:
                    currency,

                itemCurrency:
                    item.currency,
            }
        )
    }
}

/* =========================================================
   CART TOTALS
   ========================================================= */

function calculateCartTotals(items = []) {
    const currency =
        getCartCurrency(items)

    const itemCount = items.reduce(
        (sum, item) =>
            sum + item.quantity,
        0
    )

    const subtotal = roundMoney(
        items.reduce(
            (sum, item) =>
                sum +
                item.price *
                item.quantity,
            0
        )
    )

    const originalSubtotal = roundMoney(
        items.reduce(
            (sum, item) =>
                sum +
                (
                    item.originalPrice ??
                    item.price
                ) * item.quantity,
            0
        )
    )

    const savings = roundMoney(
        Math.max(
            0,
            originalSubtotal -
            subtotal
        )
    )

    const unavailableItemCount =
        items.filter(
            (item) =>
                !isBookAvailable(item)
        ).length

    const invalidQuantityCount =
        items.filter(
            (item) =>
                !Number.isInteger(
                    item.quantity
                ) ||
                item.quantity < 1 ||
                item.quantity >
                getMaximumQuantity(item)
        ).length

    const isEmpty =
        items.length === 0

    const hasUnavailableItems =
        unavailableItemCount > 0

    const hasInvalidQuantities =
        invalidQuantityCount > 0

    return {
        currency,

        itemCount,

        uniqueItemCount:
            items.length,

        subtotal,

        originalSubtotal,

        savings,

        couponDiscount: 0,

        discountTotal:
            savings,

        shippingFee: null,

        taxTotal: null,

        estimatedTotal:
            subtotal,

        total:
            subtotal,

        unavailableItemCount,

        invalidQuantityCount,

        hasUnavailableItems,

        hasInvalidQuantities,

        isEmpty,

        canCheckout:
            !isEmpty &&
            !hasUnavailableItems &&
            !hasInvalidQuantities,
    }
}

/* =========================================================
   LOCAL STORAGE
   ========================================================= */

function canUseLocalStorage() {
    return typeof window !== 'undefined'
}

function parseStoredCart(value) {
    if (!value) {
        return {
            items: [],
            updatedAt: null,
        }
    }

    try {
        const parsed =
            JSON.parse(value)

        if (Array.isArray(parsed)) {
            return {
                items:
                    normalizeCartItems(
                        parsed
                    ),

                updatedAt: null,
            }
        }

        if (
            !isObject(parsed) ||
            !Array.isArray(parsed.items)
        ) {
            return {
                items: [],
                updatedAt: null,
            }
        }

        if (
            parsed.version != null &&
            parsed.version !==
            CART_STORAGE_VERSION
        ) {
            return {
                items: [],
                updatedAt: null,
            }
        }

        return {
            items:
                normalizeCartItems(
                    parsed.items
                ),

            updatedAt:
                parsed.updatedAt ??
                null,
        }
    } catch {
        return {
            items: [],
            updatedAt: null,
        }
    }
}

function readStoredCart() {
    if (!canUseLocalStorage()) {
        return {
            items: [],
            updatedAt: null,
        }
    }

    try {
        return parseStoredCart(
            window.localStorage.getItem(
                CART_STORAGE_KEY
            )
        )
    } catch {
        return {
            items: [],
            updatedAt: null,
        }
    }
}

function persistCart(
    items,
    updatedAt
) {
    if (!canUseLocalStorage()) {
        return false
    }

    try {
        window.localStorage.setItem(
            CART_STORAGE_KEY,

            JSON.stringify({
                version:
                    CART_STORAGE_VERSION,

                items,

                updatedAt,
            })
        )

        return true
    } catch {
        return false
    }
}

/* =========================================================
   INITIAL CART STATE
   ========================================================= */

function createInitialState() {
    const storedCart =
        readStoredCart()

    return {
        items:
            storedCart.items,

        updatedAt:
            storedCart.updatedAt,

        isDrawerOpen:
            false,

        isLoading:
            false,

        error:
            null,
    }
}

/* =========================================================
   CART REDUCER
   ========================================================= */

function cartReducer(
    state,
    action
) {
    switch (action.type) {
        case CART_ACTIONS.ADD_ITEM: {
            const {
                item,
                updatedAt,
                openDrawer,
            } = action.payload

            const existingItem =
                state.items.find(
                    (entry) =>
                        entry.bookId ===
                        item.bookId
                )

            const items = existingItem
                ? state.items.map(
                    (entry) =>
                        entry.bookId ===
                            item.bookId
                            ? {
                                ...entry,
                                ...item,

                                addedAt:
                                    entry.addedAt,

                                quantity:
                                    entry.quantity +
                                    item.quantity,

                                updatedAt,
                            }
                            : entry
                )
                : [
                    ...state.items,
                    item,
                ]

            return {
                ...state,

                items,

                error: null,

                updatedAt,

                isDrawerOpen:
                    openDrawer
                        ? true
                        : state.isDrawerOpen,
            }
        }

        case CART_ACTIONS.UPDATE_QUANTITY:
            return {
                ...state,

                items: state.items.map(
                    (item) =>
                        matchesCartItem(
                            item,
                            action.payload.identifier
                        )
                            ? {
                                ...item,

                                quantity:
                                    action.payload.quantity,

                                updatedAt:
                                    action.payload.updatedAt,
                            }
                            : item
                ),

                error: null,

                updatedAt:
                    action.payload.updatedAt,
            }

        case CART_ACTIONS.REMOVE_ITEM:
            return {
                ...state,

                items: state.items.filter(
                    (item) =>
                        !matchesCartItem(
                            item,
                            action.payload.identifier
                        )
                ),

                error: null,

                updatedAt:
                    action.payload.updatedAt,
            }

        case CART_ACTIONS.CLEAR_CART:
            return {
                ...state,

                items: [],

                error: null,

                updatedAt:
                    action.payload.updatedAt,
            }

        case CART_ACTIONS.REPLACE_CART:
            return {
                ...state,

                items:
                    action.payload.items,

                error: null,

                updatedAt:
                    action.payload.updatedAt,
            }

        case CART_ACTIONS.OPEN_DRAWER:
            return {
                ...state,

                isDrawerOpen: true,
            }

        case CART_ACTIONS.CLOSE_DRAWER:
            return {
                ...state,

                isDrawerOpen: false,
            }

        case CART_ACTIONS.TOGGLE_DRAWER:
            return {
                ...state,

                isDrawerOpen:
                    !state.isDrawerOpen,
            }

        case CART_ACTIONS.SET_LOADING:
            return {
                ...state,

                isLoading:
                    Boolean(action.payload),
            }

        case CART_ACTIONS.SET_ERROR:
            return {
                ...state,

                error:
                    action.payload,
            }

        case CART_ACTIONS.CLEAR_ERROR:
            return {
                ...state,

                error: null,
            }

        default:
            return state
    }
}

/* =========================================================
   CART OPERATION RESPONSE
   ========================================================= */

function createOperationResponse(
    items,
    additionalData = {}
) {
    return {
        success: true,

        items,

        totals:
            calculateCartTotals(items),

        ...additionalData,
    }
}

/* =========================================================
   CART PROVIDER
   ========================================================= */

export function CartProvider({
    children,

    openDrawerOnAdd = true,

    enableServerPreview = false,

    sessionKey = '',
}) {
    const auth =
        useOptionalAuth()

    const [state, dispatch] =
        useReducer(
            cartReducer,
            undefined,
            createInitialState
        )

    const stateRef =
        useRef(state)

    const externalUpdateRef =
        useRef(false)

    /* =====================================================
       SERVER CART SYNCHRONIZATION

       Server retrieval remains separate from the local
       shopping cart until server mutations and guest
       merging are fully implemented.

       sessionKey must be a non-secret session generation
       identifier supplied by the parent.
       ===================================================== */

    const synchronization =
        useCartSynchronization({
            enabled:
                enableServerPreview === true,

            auth,

            sessionKey,

            allowGuest:
                false,

            refreshOnFocus:
                true,

            refreshOnReconnect:
                true,
        })

    const cartEnabled =
        synchronization.cartEnabled

    /* =====================================================
       SYNCHRONOUS ACTION DISPATCH
       ===================================================== */

    const dispatchCart = useCallback(
        (action) => {
            stateRef.current =
                cartReducer(
                    stateRef.current,
                    action
                )

            dispatch(action)

            return stateRef.current
        },
        []
    )

    /* =====================================================
       PERSIST CART
       ===================================================== */

    useEffect(() => {
        if (externalUpdateRef.current) {
            externalUpdateRef.current =
                false

            return
        }

        persistCart(
            state.items,
            state.updatedAt
        )
    }, [
        state.items,
        state.updatedAt,
    ])

    /* =====================================================
       CROSS-TAB SYNCHRONIZATION
       ===================================================== */

    useEffect(() => {
        if (
            typeof window === 'undefined'
        ) {
            return undefined
        }

        function handleStorage(event) {
            if (
                event.key !== CART_STORAGE_KEY &&
                event.key !== null
            ) {
                return
            }

            if (
                event.storageArea !==
                window.localStorage
            ) {
                return
            }

            const storedCart =
                readStoredCart()

            externalUpdateRef.current =
                true

            dispatchCart({
                type:
                    CART_ACTIONS.REPLACE_CART,

                payload: {
                    items:
                        storedCart.items,

                    updatedAt:
                        storedCart.updatedAt,
                },
            })
        }

        window.addEventListener(
            'storage',
            handleStorage
        )

        return () => {
            window.removeEventListener(
                'storage',
                handleStorage
            )
        }
    }, [dispatchCart])

    /* =====================================================
       ERROR MANAGEMENT
       ===================================================== */

    const setError = useCallback(
        (error) => {
            const resolvedError =
                error instanceof Error
                    ? error
                    : new CartError(
                        normalizeText(error) ||
                        'A shopping bag error occurred.'
                    )

            dispatchCart({
                type:
                    CART_ACTIONS.SET_ERROR,

                payload:
                    resolvedError,
            })
        },
        [dispatchCart]
    )

    const clearError = useCallback(
        () => {
            dispatchCart({
                type:
                    CART_ACTIONS.CLEAR_ERROR,
            })
        },
        [dispatchCart]
    )

    /* =====================================================
       LOADING MANAGEMENT
       ===================================================== */

    const setLoading = useCallback(
        (loading) => {
            dispatchCart({
                type:
                    CART_ACTIONS.SET_LOADING,

                payload:
                    loading,
            })
        },
        [dispatchCart]
    )

    /* =====================================================
       CART AVAILABILITY
       ===================================================== */

    const requireCartEnabled =
        useCallback(() => {
            if (!cartEnabled) {
                throw new CartError(
                    'The shopping bag is currently unavailable.',
                    'CART_DISABLED'
                )
            }
        }, [cartEnabled])

    /* =====================================================
       ADD BOOK TO CART
       ===================================================== */

    const addToCart = useCallback(
        async (
            book,
            quantity = 1,
            options = {}
        ) => {
            try {
                requireCartEnabled()

                const item =
                    createCartItem(
                        book,
                        quantity
                    )

                const currentItems =
                    stateRef.current.items

                validateCartCurrency(
                    currentItems,
                    item
                )

                const existingItem =
                    currentItems.find(
                        (entry) =>
                            entry.bookId ===
                            item.bookId
                    )

                if (
                    !existingItem &&
                    currentItems.length >=
                    MAX_CART_ITEMS
                ) {
                    throw new CartError(
                        'Your shopping bag has reached its maximum number of distinct books.',
                        'CART_LIMIT_REACHED'
                    )
                }

                const combinedQuantity =
                    (
                        existingItem?.quantity ??
                        0
                    ) + item.quantity

                normalizeQuantity(
                    combinedQuantity
                )

                validateStock(
                    item,
                    combinedQuantity
                )

                const updatedAt =
                    new Date().toISOString()

                const shouldOpenDrawer =
                    options.openDrawer ??
                    openDrawerOnAdd

                const nextState =
                    dispatchCart({
                        type:
                            CART_ACTIONS.ADD_ITEM,

                        payload: {
                            item,

                            updatedAt,

                            openDrawer:
                                Boolean(
                                    shouldOpenDrawer
                                ),
                        },
                    })

                const addedItem =
                    nextState.items.find(
                        (entry) =>
                            entry.bookId ===
                            item.bookId
                    ) ?? null

                return createOperationResponse(
                    nextState.items,
                    {
                        item:
                            addedItem,
                    }
                )
            } catch (error) {
                setError(error)

                throw error
            }
        },
        [
            requireCartEnabled,
            openDrawerOnAdd,
            dispatchCart,
            setError,
        ]
    )

    /* =====================================================
       UPDATE CART ITEM QUANTITY
       ===================================================== */

    const updateQuantity = useCallback(
        async (
            identifier,
            quantity
        ) => {
            try {
                requireCartEnabled()

                const resolvedQuantity =
                    normalizeQuantity(
                        quantity
                    )

                const item =
                    stateRef.current.items.find(
                        (entry) =>
                            matchesCartItem(
                                entry,
                                identifier
                            )
                    )

                if (!item) {
                    throw new CartError(
                        'Cart item not found.',
                        'CART_ITEM_NOT_FOUND'
                    )
                }

                /*
                 * Allow a customer to reduce an invalid
                 * quantity even when the item is currently
                 * unavailable.
                 */

                if (
                    resolvedQuantity >=
                    item.quantity
                ) {
                    validateStock(
                        item,
                        resolvedQuantity
                    )
                }

                const nextState =
                    dispatchCart({
                        type:
                            CART_ACTIONS.UPDATE_QUANTITY,

                        payload: {
                            identifier:
                                item.id,

                            quantity:
                                resolvedQuantity,

                            updatedAt:
                                new Date().toISOString(),
                        },
                    })

                return createOperationResponse(
                    nextState.items,
                    {
                        item:
                            nextState.items.find(
                                (entry) =>
                                    entry.id ===
                                    item.id
                            ) ?? null,
                    }
                )
            } catch (error) {
                setError(error)

                throw error
            }
        },
        [
            requireCartEnabled,
            dispatchCart,
            setError,
        ]
    )

    /* =====================================================
       REMOVE CART ITEM
       ===================================================== */

    const removeFromCart = useCallback(
        async (identifier) => {
            const nextState =
                dispatchCart({
                    type:
                        CART_ACTIONS.REMOVE_ITEM,

                    payload: {
                        identifier,

                        updatedAt:
                            new Date().toISOString(),
                    },
                })

            return createOperationResponse(
                nextState.items
            )
        },
        [dispatchCart]
    )

    /* =====================================================
       INCREASE QUANTITY
       ===================================================== */

    const increaseQuantity = useCallback(
        async (identifier) => {
            const item =
                stateRef.current.items.find(
                    (entry) =>
                        matchesCartItem(
                            entry,
                            identifier
                        )
                )

            if (!item) {
                const error =
                    new CartError(
                        'Cart item not found.',
                        'CART_ITEM_NOT_FOUND'
                    )

                setError(error)

                throw error
            }

            return updateQuantity(
                item.id,
                item.quantity + 1
            )
        },
        [
            updateQuantity,
            setError,
        ]
    )

    /* =====================================================
       DECREASE QUANTITY
       ===================================================== */

    const decreaseQuantity = useCallback(
        async (identifier) => {
            const item =
                stateRef.current.items.find(
                    (entry) =>
                        matchesCartItem(
                            entry,
                            identifier
                        )
                )

            if (!item) {
                const error =
                    new CartError(
                        'Cart item not found.',
                        'CART_ITEM_NOT_FOUND'
                    )

                setError(error)

                throw error
            }

            if (item.quantity <= 1) {
                return createOperationResponse(
                    stateRef.current.items
                )
            }

            return updateQuantity(
                item.id,
                item.quantity - 1
            )
        },
        [
            updateQuantity,
            setError,
        ]
    )

    /* =====================================================
       CLEAR CART
       ===================================================== */

    const clearCart = useCallback(
        async () => {
            dispatchCart({
                type:
                    CART_ACTIONS.CLEAR_CART,

                payload: {
                    updatedAt:
                        new Date().toISOString(),
                },
            })

            return createOperationResponse(
                []
            )
        },
        [dispatchCart]
    )

    /* =====================================================
       REPLACE LOCAL CART

       This operation replaces local items only.

       It must not be used to adopt a customer-owned
       server cart automatically.
       ===================================================== */

    const replaceCart = useCallback(
        (cart) => {
            const sourceItems =
                Array.isArray(cart)
                    ? cart
                    : cart?.items

            if (
                !Array.isArray(
                    sourceItems
                )
            ) {
                const error =
                    new CartError(
                        'Invalid shopping bag information.',
                        'INVALID_CART_ITEMS'
                    )

                setError(error)

                throw error
            }

            const items =
                normalizeCartItems(
                    sourceItems
                )

            dispatchCart({
                type:
                    CART_ACTIONS.REPLACE_CART,

                payload: {
                    items,

                    updatedAt:
                        new Date().toISOString(),
                },
            })

            return {
                items,

                totals:
                    calculateCartTotals(
                        items
                    ),
            }
        },
        [
            dispatchCart,
            setError,
        ]
    )

    /* =====================================================
       CART DRAWER MANAGEMENT
       ===================================================== */

    const openCart = useCallback(
        () => {
            dispatchCart({
                type:
                    CART_ACTIONS.OPEN_DRAWER,
            })
        },
        [dispatchCart]
    )

    const closeCart = useCallback(
        () => {
            dispatchCart({
                type:
                    CART_ACTIONS.CLOSE_DRAWER,
            })
        },
        [dispatchCart]
    )

    const toggleCart = useCallback(
        () => {
            dispatchCart({
                type:
                    CART_ACTIONS.TOGGLE_DRAWER,
            })
        },
        [dispatchCart]
    )

    /* =====================================================
       CART ITEM LOOKUP
       ===================================================== */

    const getCartItem = useCallback(
        (identifier) =>
            state.items.find(
                (item) =>
                    matchesCartItem(
                        item,
                        identifier
                    )
            ) ?? null,
        [state.items]
    )

    const isInCart = useCallback(
        (identifier) =>
            Boolean(
                getCartItem(
                    identifier
                )
            ),
        [getCartItem]
    )

    const getItemQuantity = useCallback(
        (identifier) =>
            getCartItem(identifier)
                ?.quantity ?? 0,
        [getCartItem]
    )

    /* =====================================================
       DERIVED CART TOTALS
       ===================================================== */

    const totals = useMemo(
        () =>
            calculateCartTotals(
                state.items
            ),
        [state.items]
    )

    /* =====================================================
       ENRICHED CART ITEMS
       ===================================================== */

    const cartItems = useMemo(
        () =>
            state.items.map((item) => ({
                ...item,

                lineTotal: roundMoney(
                    item.price *
                    item.quantity
                ),

                lineSubtotal: roundMoney(
                    item.price *
                    item.quantity
                ),

                lineSavings: roundMoney(
                    Math.max(
                        0,
                        (
                            (
                                item.originalPrice ??
                                item.price
                            ) - item.price
                        ) * item.quantity
                    )
                ),

                maximumQuantity:
                    getMaximumQuantity(
                        item
                    ),

                isAvailable:
                    isBookAvailable(
                        item
                    ),

                hasInvalidQuantity:
                    item.quantity >
                    getMaximumQuantity(
                        item
                    ),
            })),
        [state.items]
    )

    /* =====================================================
       LOCAL CART METADATA

       The local cart has no authoritative server ID.
       Never substitute a customer server cart ID for
       the local cart.
       ===================================================== */

    const cart = useMemo(
        () => ({
            id: null,

            cartId: null,

            version: null,

            currency:
                totals.currency,

            items:
                cartItems,

            totals,

            coupon: null,

            shipping: null,

            updatedAt:
                state.updatedAt,

            storageMode:
                'local',

            pricingSource:
                'local-estimate',

            isServerConnected:
                false,

            requiresServerValidation:
                true,
        }),
        [
            cartItems,
            totals,
            state.updatedAt,
        ]
    )

    /* =====================================================
       SERVER CART PREVIEW

       Server metadata is exposed independently from
       the local shopping cart.
       ===================================================== */

    const serverCart =
        synchronization.serverCart

    const serverCartId =
        synchronization.cartId

    const serverCartVersion =
        synchronization.cartVersion

    const serverTotals =
        synchronization.serverTotals

    const serverCoupon =
        synchronization.serverCoupon

    const synchronizationStatus =
        synchronization.status

    const isSynchronizing =
        synchronization.isSynchronizing

    const synchronizationError =
        synchronization.errorMessage

    const isServerPreviewConnected =
        synchronization.isServerConnected

    const refreshServerCart =
        synchronization.refresh

    /*
     * Remains false until the authoritative server cart,
     * mutation operations and checkout validation are
     * integrated.
     */

    const canServerCheckout =
        false

    /* =====================================================
       PUBLIC CONTEXT VALUE
       ===================================================== */

    const value = useMemo(
        () => ({
            /* =============================================
               CART DATA
               ============================================= */

            items:
                cartItems,

            cartItems,

            cart,

            cartId: null,

            cartVersion: null,

            totals,

            currency:
                totals.currency,

            /* =============================================
               CART COUNTERS
               ============================================= */

            itemCount:
                totals.itemCount,

            cartCount:
                totals.itemCount,

            totalItems:
                totals.itemCount,

            uniqueItemCount:
                totals.uniqueItemCount,

            /* =============================================
               FINANCIAL TOTALS
               ============================================= */

            subtotal:
                totals.subtotal,

            originalSubtotal:
                totals.originalSubtotal,

            savings:
                totals.savings,

            couponDiscount:
                totals.couponDiscount,

            discountTotal:
                totals.discountTotal,

            shippingFee:
                totals.shippingFee,

            taxTotal:
                totals.taxTotal,

            estimatedTotal:
                totals.estimatedTotal,

            total:
                totals.total,

            pricingSource:
                'local-estimate',

            /* =============================================
               CART STATE
               ============================================= */

            cartEnabled,

            isEmpty:
                totals.isEmpty,

            canCheckout:
                cartEnabled &&
                totals.canCheckout,

            canServerCheckout,

            requiresServerValidation:
                true,

            hasUnavailableItems:
                totals.hasUnavailableItems,

            hasInvalidQuantities:
                totals.hasInvalidQuantities,

            isLoading:
                state.isLoading,

            error:
                state.error,

            hasError:
                Boolean(state.error),

            updatedAt:
                state.updatedAt,

            /* =============================================
               PERSISTENCE MODE
               ============================================= */

            storageMode:
                'local',

            isLocalMode:
                true,

            isServerConnected:
                false,

            /* =============================================
               SERVER CART PREVIEW
               ============================================= */

            serverCart,

            serverCartId,

            serverCartVersion,

            serverTotals,

            serverCoupon,

            isServerPreviewConnected,

            synchronizationStatus,

            isSynchronizing,

            synchronizationError,

            hasSynchronizationError:
                synchronization.hasError,

            lastSynchronizedAt:
                synchronization.lastSynchronizedAt,

            serverCartExpiresAt:
                synchronization.expiresAt,

            serverModeEnabled:
                synchronization.serverModeEnabled,

            refreshServerCart,

            synchronizeCart:
                refreshServerCart,

            retrySynchronization:
                refreshServerCart,

            /* =============================================
               DRAWER STATE
               ============================================= */

            isDrawerOpen:
                state.isDrawerOpen,

            isCartOpen:
                state.isDrawerOpen,

            /* =============================================
               CART OPERATIONS
               ============================================= */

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

            /* =============================================
               ITEM LOOKUP
               ============================================= */

            getCartItem,

            getItem:
                getCartItem,

            isInCart,

            getItemQuantity,

            /* =============================================
               DRAWER OPERATIONS
               ============================================= */

            openCart,

            closeCart,

            toggleCart,

            openCartDrawer:
                openCart,

            closeCartDrawer:
                closeCart,

            toggleCartDrawer:
                toggleCart,

            /* =============================================
               ERROR AND LOADING MANAGEMENT
               ============================================= */

            setError,

            clearError,

            setLoading,
        }),
        [
            cartItems,
            cart,
            totals,
            cartEnabled,
            canServerCheckout,
            state.isLoading,
            state.error,
            state.updatedAt,
            state.isDrawerOpen,
            serverCart,
            serverCartId,
            serverCartVersion,
            serverTotals,
            serverCoupon,
            isServerPreviewConnected,
            synchronizationStatus,
            isSynchronizing,
            synchronizationError,
            synchronization.hasError,
            synchronization.lastSynchronizedAt,
            synchronization.expiresAt,
            synchronization.serverModeEnabled,
            refreshServerCart,
            addToCart,
            updateQuantity,
            removeFromCart,
            increaseQuantity,
            decreaseQuantity,
            clearCart,
            replaceCart,
            getCartItem,
            isInCart,
            getItemQuantity,
            openCart,
            closeCart,
            toggleCart,
            setError,
            clearError,
            setLoading,
        ]
    )

    /* =====================================================
       CONTEXT PROVIDER
       ===================================================== */

    return (
        <CartContext.Provider value={value}>
            {children}
        </CartContext.Provider>
    )
}