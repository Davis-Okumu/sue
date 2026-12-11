import { paymentsConfig, checkoutConfig } from '../config/env.js'

import {
    apiGet,
    apiPost,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

/* =========================================================
   SUE — PAYMENTS SERVICE
   ========================================================= */

const CHECKOUT_ENABLED =
    checkoutConfig.enabled

const PAYMENTS_ENABLED =
    paymentsConfig.enabled

const MPESA_ENABLED =
    paymentsConfig.mpesaEnabled

const CARD_PAYMENTS_ENABLED =
    paymentsConfig.cardEnabled

const CASH_ON_DELIVERY_ENABLED =
    paymentsConfig.cashOnDeliveryEnabled

const DEFAULT_CURRENCY = 'KES'

const DEFAULT_POLL_INTERVAL = 5000

const DEFAULT_POLL_TIMEOUT = 120000

/* =========================================================
   PAYMENT ENDPOINTS
   ========================================================= */

const ENDPOINTS = Object.freeze({
    configuration: '/payments/config',

    methods: '/payments/methods',

    initiate: '/payments/initiate',

    payment: (id) =>
        `/payments/${encodeURIComponent(id)}`,

    status: (id) =>
        `/payments/${encodeURIComponent(id)}/status`,

    retry: (id) =>
        `/payments/${encodeURIComponent(id)}/retry`,

    cancel: (id) =>
        `/payments/${encodeURIComponent(id)}/cancel`,

    orderPayments: (id) =>
        `/account/orders/${encodeURIComponent(id)}/payments`,

    csrf: '/auth/csrf',
})

/* =========================================================
   PAYMENT METHODS
   ========================================================= */

export const PAYMENT_METHODS = Object.freeze({
    MPESA: 'mpesa',

    CARD: 'card',

    CASH_ON_DELIVERY: 'cash_on_delivery',
})

export const PAYMENT_PROVIDERS = Object.freeze({
    MPESA: 'mpesa',

    CARD_GATEWAY: 'card_gateway',

    OFFLINE: 'offline',
})

/* =========================================================
   PAYMENT STATUSES
   ========================================================= */

export const PAYMENT_STATUSES = Object.freeze({
    UNPAID: 'unpaid',

    INITIATED: 'initiated',

    PENDING: 'pending',

    PROCESSING: 'processing',

    AUTHORIZED: 'authorized',

    PAID: 'paid',

    FAILED: 'failed',

    CANCELLED: 'cancelled',

    EXPIRED: 'expired',

    PARTIALLY_REFUNDED: 'partially_refunded',

    REFUNDED: 'refunded',
})

const PAYMENT_STATUS_LABELS = Object.freeze({
    unpaid: 'Awaiting Payment',

    initiated: 'Payment Initiated',

    pending: 'Payment Pending',

    processing: 'Processing Payment',

    authorized: 'Payment Authorized',

    paid: 'Payment Successful',

    failed: 'Payment Failed',

    cancelled: 'Payment Cancelled',

    expired: 'Payment Expired',

    partially_refunded: 'Partially Refunded',

    refunded: 'Refunded',
})

const PAYMENT_METHOD_LABELS = Object.freeze({
    mpesa: 'M-Pesa',

    card: 'Debit or Credit Card',

    cash_on_delivery: 'Cash on Delivery',
})

const TERMINAL_PAYMENT_STATUSES = new Set([
    PAYMENT_STATUSES.PAID,
    PAYMENT_STATUSES.FAILED,
    PAYMENT_STATUSES.CANCELLED,
    PAYMENT_STATUSES.EXPIRED,
    PAYMENT_STATUSES.PARTIALLY_REFUNDED,
    PAYMENT_STATUSES.REFUNDED,
])

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function createError(
    message,
    code,
    status = 400,
    details = null
) {
    return new ApiError(message, {
        status,
        code,
        details,
    })
}

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function requireObject(value) {
    if (!isObject(value)) {
        throw createError(
            'The server returned an invalid payment response.',
            'INVALID_PAYMENT_RESPONSE',
            502
        )
    }

    return value
}

function normalizeText(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim()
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

    if (
        !id ||
        id.length > 200 ||
        !/^[A-Za-z0-9_-]+$/.test(id)
    ) {
        return ''
    }

    return id
}

function requireId(value, label = 'Identifier') {
    const id = normalizeId(value)

    if (!id) {
        throw createError(
            `${label} is required or invalid.`,
            'INVALID_IDENTIFIER'
        )
    }

    return id
}

function normalizeMoney(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean' ||
        typeof value === 'object'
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
    const currency = normalizeText(value)
        .toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : DEFAULT_CURRENCY
}

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString()
}

function normalizeStatus(value) {
    return normalizeText(value)
        .toLowerCase()
        .replace(/[\s-]+/g, '_') || 'unknown'
}

function normalizeMethod(value) {
    return normalizeText(value)
        .toLowerCase()
        .replace(/[\s-]+/g, '_')
}

function normalizeInteger(
    value,
    fallback,
    minimum,
    maximum
) {
    const number = Number(value)

    if (!Number.isFinite(number)) {
        return fallback
    }

    return Math.min(
        maximum,
        Math.max(
            minimum,
            Math.floor(number)
        )
    )
}

/* =========================================================
   FEATURE AVAILABILITY
   ========================================================= */

function isPaymentMethodEnabled(method) {
    switch (normalizeMethod(method)) {
        case PAYMENT_METHODS.MPESA:
            return MPESA_ENABLED

        case PAYMENT_METHODS.CARD:
            return CARD_PAYMENTS_ENABLED

        case PAYMENT_METHODS.CASH_ON_DELIVERY:
            return CASH_ON_DELIVERY_ENABLED

        default:
            return false
    }
}

function ensureLivePayments() {
    if (USE_MOCK_DATA) {
        throw createError(
            'Live payments are unavailable in preview mode.',
            'MOCK_PAYMENTS_UNAVAILABLE',
            503
        )
    }

    if (!PAYMENTS_ENABLED) {
        throw createError(
            'Payment services are currently unavailable.',
            'PAYMENTS_DISABLED',
            503
        )
    }
}

function ensurePaymentInitiationAvailable() {
    ensureLivePayments()

    if (!CHECKOUT_ENABLED) {
        throw createError(
            'Checkout is currently unavailable.',
            'CHECKOUT_DISABLED',
            503
        )
    }
}

function requirePaymentMethod(value) {
    const method = normalizeMethod(value)

    if (
        !Object.values(PAYMENT_METHODS)
            .includes(method)
    ) {
        throw createError(
            'Select a supported payment method.',
            'INVALID_PAYMENT_METHOD'
        )
    }

    if (!isPaymentMethodEnabled(method)) {
        throw createError(
            'The selected payment method is unavailable.',
            'PAYMENT_METHOD_DISABLED',
            503
        )
    }

    return method
}

/* =========================================================
   REQUEST OPTIONS AND CSRF
   ========================================================= */

function getRequestOptions(options = {}) {
    return {
        signal: options.signal,

        headers: {
            ...(options.headers || {}),
        },
    }
}

async function getMutationOptions(
    options = {},
    idempotencyKey = null
) {
    const requestOptions =
        getRequestOptions(options)

    const response = await apiGet(
        ENDPOINTS.csrf,
        requestOptions
    )

    const csrfToken = normalizeText(
        response?.csrfToken ??
        response?.token
    )

    if (!csrfToken) {
        throw createError(
            'Unable to initialize a secure payment request.',
            'CSRF_TOKEN_UNAVAILABLE',
            503
        )
    }

    return {
        ...requestOptions,

        headers: {
            ...requestOptions.headers,

            'X-CSRF-Token': csrfToken,

            ...(idempotencyKey
                ? {
                    'Idempotency-Key':
                        idempotencyKey,
                }
                : {}),
        },
    }
}

/* =========================================================
   IDEMPOTENCY
   ========================================================= */

export function createPaymentIdempotencyKey() {
    if (
        typeof globalThis.crypto?.randomUUID !==
        'function'
    ) {
        throw createError(
            'Unable to initialize a secure payment request.',
            'IDEMPOTENCY_UNAVAILABLE',
            503
        )
    }

    return `sue-payment-${globalThis.crypto.randomUUID()}`
}

function requireIdempotencyKey(value) {
    const key = normalizeText(value)

    if (
        key.length < 16 ||
        key.length > 200 ||
        !/^[A-Za-z0-9_-]+$/.test(key)
    ) {
        throw createError(
            'A valid payment request identifier is required.',
            'INVALID_IDEMPOTENCY_KEY'
        )
    }

    return key
}

/* =========================================================
   PAYMENT METHOD NORMALIZATION
   ========================================================= */

function normalizePaymentMethod(method) {
    const source = requireObject(method)

    const code = normalizeMethod(
        source.code ??
        source.method ??
        source.id
    )

    return {
        id: normalizeId(
            source.id ?? code
        ) || null,

        code,

        name: normalizeText(
            source.name ??
            source.label,
            getPaymentMethodLabel(code)
        ),

        description: normalizeText(
            source.description
        ),

        provider: normalizeText(
            source.provider
        ),

        available:
            source.available === true &&
            isPaymentMethodEnabled(code),

        enabled:
            source.enabled !== false &&
            isPaymentMethodEnabled(code),

        requiresPhone:
            source.requiresPhone === true ||
            code === PAYMENT_METHODS.MPESA,

        requiresRedirect:
            source.requiresRedirect === true ||
            code === PAYMENT_METHODS.CARD,

        currency: normalizeCurrency(
            source.currency
        ),

        minimumAmount: normalizeMoney(
            source.minimumAmount
        ),

        maximumAmount: normalizeMoney(
            source.maximumAmount
        ),

        instructions: normalizeText(
            source.instructions
        ),

        unavailableReason: normalizeText(
            source.unavailableReason
        ),

        sortOrder: normalizeInteger(
            source.sortOrder,
            0,
            0,
            10000
        ),
    }
}

/* =========================================================
   PAYMENT NORMALIZATION
   ========================================================= */

function normalizePayment(payment) {
    const source = requireObject(payment)

    const id = requireId(
        source.publicId ??
        source.public_id ??
        source.id ??
        source.paymentId,
        'Payment identifier'
    )

    const status = normalizeStatus(
        source.status ??
        source.paymentStatus
    )

    const method = normalizeMethod(
        source.method ??
        source.paymentMethod
    )

    const amount = normalizeMoney(
        source.amount ??
        source.totalAmount
    )

    if (amount === null) {
        throw createError(
            'The server returned an invalid payment amount.',
            'INVALID_PAYMENT_AMOUNT',
            502
        )
    }

    return {
        id,

        orderId: requireId(
            source.orderId ??
            source.order_id ??
            source.order?.id,
            'Order identifier'
        ),

        reference: normalizeText(
            source.reference ??
            source.paymentReference
        ),

        transactionReference: normalizeText(
            source.transactionReference ??
            source.transaction_reference
        ),

        receiptNumber: normalizeText(
            source.receiptNumber ??
            source.receipt_number
        ),

        method,

        methodLabel:
            getPaymentMethodLabel(method),

        provider: normalizeText(
            source.provider
        ),

        status,

        statusLabel:
            getPaymentStatusLabel(status),

        amount,

        currency: normalizeCurrency(
            source.currency
        ),

        verified:
            source.verified === true,

        amountPaid: normalizeMoney(
            source.amountPaid
        ),

        amountRefunded: normalizeMoney(
            source.amountRefunded
        ),

        failureCode: normalizeText(
            source.failureCode
        ),

        canRetry:
            source.canRetry === true,

        canCancel:
            source.canCancel === true,

        createdAt: normalizeDate(
            source.createdAt ??
            source.created_at
        ),

        updatedAt: normalizeDate(
            source.updatedAt ??
            source.updated_at
        ),

        paidAt: normalizeDate(
            source.paidAt ??
            source.paid_at
        ),

        expiresAt: normalizeDate(
            source.expiresAt ??
            source.expires_at
        ),

        verifiedAt: normalizeDate(
            source.verifiedAt
        ),
    }
}

/* =========================================================
   PAYMENT NEXT ACTION

   Card credentials must never pass through this service.
   Hosted payment URLs are validated separately.
   ========================================================= */

function normalizeNextAction(action) {
    if (!isObject(action)) {
        return null
    }

    const type = normalizeStatus(
        action.type
    )

    if (
        ![
            'await_confirmation',
            'redirect',
            'none',
        ].includes(type)
    ) {
        throw createError(
            'Unsupported payment action.',
            'INVALID_PAYMENT_ACTION',
            502
        )
    }

    return {
        type,

        message: normalizeText(
            action.message
        ),

        redirectUrl:
            type === 'redirect'
                ? validateHostedPaymentUrl(
                    action.redirectUrl ??
                    action.url
                )
                : null,

        expiresAt: normalizeDate(
            action.expiresAt
        ),

        pollAfterSeconds: normalizeInteger(
            action.pollAfterSeconds,
            5,
            3,
            60
        ),
    }
}

/* =========================================================
   HOSTED PAYMENT URL VALIDATION
   ========================================================= */

function getAllowedPaymentOrigins() {
    const configuredOrigins =
        normalizeText(
            paymentsConfig.allowedOrigins.join(',')
        )

    return configuredOrigins
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
        .flatMap((origin) => {
            try {
                const url = new URL(origin)

                if (
                    url.protocol !== 'https:' ||
                    url.username ||
                    url.password ||
                    url.pathname !== '/' ||
                    url.search ||
                    url.hash
                ) {
                    return []
                }

                return [url.origin]
            } catch {
                return []
            }
        })
}

export function validateHostedPaymentUrl(value) {
    const rawUrl = normalizeText(value)

    let url

    try {
        url = new URL(rawUrl)
    } catch {
        throw createError(
            'The payment gateway URL is invalid.',
            'INVALID_PAYMENT_REDIRECT',
            502
        )
    }

    const allowedOrigins =
        getAllowedPaymentOrigins()

    if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        !allowedOrigins.includes(url.origin)
    ) {
        throw createError(
            'The payment gateway is not approved.',
            'UNTRUSTED_PAYMENT_REDIRECT',
            502
        )
    }

    return url.href
}

/* =========================================================
   PAYMENT CONFIGURATION
   ========================================================= */

export async function getPaymentConfig(
    options = {}
) {
    if (
        USE_MOCK_DATA ||
        !PAYMENTS_ENABLED ||
        !CHECKOUT_ENABLED
    ) {
        return {
            enabled: false,

            isMock: USE_MOCK_DATA,

            currency: DEFAULT_CURRENCY,

            methods: [],

            mpesaEnabled: false,

            cardPaymentsEnabled: false,

            cashOnDeliveryEnabled: false,

            message:
                'Payments are currently unavailable.',
        }
    }

    const response = await apiGet(
        ENDPOINTS.configuration,
        getRequestOptions(options)
    )

    const config = requireObject(
        response?.config ?? response
    )

    const enabled =
        config.enabled === true

    const methods = Array.isArray(config.methods)
        ? config.methods
            .map(normalizePaymentMethod)
            .filter((method) =>
                enabled &&
                method.enabled &&
                method.available
            )
        : []

    return {
        enabled,

        isMock: false,

        currency: normalizeCurrency(
            config.currency
        ),

        methods,

        mpesaEnabled:
            enabled &&
            MPESA_ENABLED &&
            config.mpesaEnabled === true,

        cardPaymentsEnabled:
            enabled &&
            CARD_PAYMENTS_ENABLED &&
            config.cardPaymentsEnabled === true,

        cashOnDeliveryEnabled:
            enabled &&
            CASH_ON_DELIVERY_ENABLED &&
            config.cashOnDeliveryEnabled === true,

        message: normalizeText(
            config.message
        ),
    }
}

/* =========================================================
   AVAILABLE PAYMENT METHODS
   ========================================================= */

export async function getPaymentMethods(
    query = {},
    options = {}
) {
    if (
        USE_MOCK_DATA ||
        !PAYMENTS_ENABLED ||
        !CHECKOUT_ENABLED
    ) {
        return []
    }

    const params = {}

    if (query.orderId) {
        params.orderId = requireId(
            query.orderId,
            'Order identifier'
        )
    }

    if (query.quoteId) {
        params.quoteId = requireId(
            query.quoteId,
            'Checkout quotation'
        )
    }

    if (query.deliveryMethodId) {
        params.deliveryMethodId =
            requireId(
                query.deliveryMethodId,
                'Delivery method'
            )
    }

    const response = await apiGet(
        ENDPOINTS.methods,
        {
            ...getRequestOptions(options),
            params,
        }
    )

    const methods =
        Array.isArray(response)
            ? response
            : response?.items ??
            response?.methods

    if (!Array.isArray(methods)) {
        throw createError(
            'Invalid payment methods response.',
            'INVALID_PAYMENT_METHODS_RESPONSE',
            502
        )
    }

    return methods
        .map(normalizePaymentMethod)
        .filter((method) =>
            method.enabled &&
            method.available
        )
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
}

/* =========================================================
   PAYMENT INITIATION

   The server determines the amount and currency.
   No card number, PIN or security code is accepted.
   ========================================================= */

export async function initiatePayment(
    payload = {},
    options = {}
) {
    ensurePaymentInitiationAvailable()

    const method = requirePaymentMethod(
        payload.method ??
        payload.paymentMethod
    )

    const orderId = requireId(
        payload.orderId,
        'Order identifier'
    )

    const idempotencyKey =
        requireIdempotencyKey(
            options.idempotencyKey ??
            payload.idempotencyKey
        )

    const request = {
        orderId,
        method,
    }

    /*
     * Provider-specific customer authorization
     * will be handled by the backend and the
     * provider's approved payment interface.
     */

    const response = await apiPost(
        ENDPOINTS.initiate,
        request,
        await getMutationOptions(
            options,
            idempotencyKey
        )
    )

    const result = requireObject(response)

    const payment = normalizePayment(
        result.payment ?? result
    )

    if (
        payment.orderId !== orderId ||
        payment.method !== method
    ) {
        throw createError(
            'The payment response does not match the order.',
            'PAYMENT_RESPONSE_MISMATCH',
            502
        )
    }

    return {
        payment,

        nextAction: normalizeNextAction(
            result.nextAction
        ),

        idempotencyKey,

        message: normalizeText(
            result.message
        ),
    }
}

/* =========================================================
   PROVIDER-SPECIFIC INTERFACES
   ========================================================= */

export function initiateMpesaPayment(
    payload = {},
    options = {}
) {
    return initiatePayment(
        {
            ...payload,

            method: PAYMENT_METHODS.MPESA,
        },
        options
    )
}

export function initiateCardPayment(
    payload = {},
    options = {}
) {
    return initiatePayment(
        {
            ...payload,

            method: PAYMENT_METHODS.CARD,
        },
        options
    )
}

export function initiateCashOnDelivery(
    payload = {},
    options = {}
) {
    return initiatePayment(
        {
            ...payload,

            method:
                PAYMENT_METHODS.CASH_ON_DELIVERY,
        },
        options
    )
}

/* =========================================================
   RETRIEVE PAYMENT DETAILS
   ========================================================= */

export async function getPaymentById(
    paymentId,
    options = {}
) {
    ensureLivePayments()

    const id = requireId(
        paymentId,
        'Payment identifier'
    )

    const response = await apiGet(
        ENDPOINTS.payment(id),
        getRequestOptions(options)
    )

    const payment = normalizePayment(
        response?.payment ?? response
    )

    if (payment.id !== id) {
        throw createError(
            'The payment response does not match the request.',
            'PAYMENT_RESPONSE_MISMATCH',
            502
        )
    }

    return payment
}

/* =========================================================
   PAYMENT STATUS
   ========================================================= */

export async function getPaymentStatus(
    paymentId,
    options = {}
) {
    ensureLivePayments()

    const id = requireId(
        paymentId,
        'Payment identifier'
    )

    const response = await apiGet(
        ENDPOINTS.status(id),
        getRequestOptions(options)
    )

    const payment = normalizePayment(
        response?.payment ?? response
    )

    if (payment.id !== id) {
        throw createError(
            'The payment status does not match the request.',
            'PAYMENT_RESPONSE_MISMATCH',
            502
        )
    }

    return payment
}

/* =========================================================
   ORDER PAYMENT HISTORY
   ========================================================= */

export async function getOrderPayments(
    orderId,
    options = {}
) {
    if (USE_MOCK_DATA) {
        return []
    }

    ensureLivePayments()

    const id = requireId(
        orderId,
        'Order identifier'
    )

    const response = await apiGet(
        ENDPOINTS.orderPayments(id),
        getRequestOptions(options)
    )

    const payments =
        Array.isArray(response)
            ? response
            : response?.items ??
            response?.payments

    if (!Array.isArray(payments)) {
        throw createError(
            'Invalid order payments response.',
            'INVALID_PAYMENTS_RESPONSE',
            502
        )
    }

    const normalizedPayments =
        payments.map(normalizePayment)

    if (
        normalizedPayments.some(
            (payment) =>
                payment.orderId !== id
        )
    ) {
        throw createError(
            'The payment history does not match the order.',
            'PAYMENT_RESPONSE_MISMATCH',
            502
        )
    }

    return normalizedPayments
}

/* =========================================================
   PAYMENT RETRY
   ========================================================= */

export async function retryPayment(
    paymentId,
    payload = {},
    options = {}
) {
    ensurePaymentInitiationAvailable()

    const id = requireId(
        paymentId,
        'Payment identifier'
    )

    const idempotencyKey =
        requireIdempotencyKey(
            options.idempotencyKey ??
            payload.idempotencyKey
        )

    const request = {}

    if (payload.method) {
        request.method =
            requirePaymentMethod(
                payload.method
            )
    }

    const response = await apiPost(
        ENDPOINTS.retry(id),
        request,
        await getMutationOptions(
            options,
            idempotencyKey
        )
    )

    const result = requireObject(response)

    return {
        payment: normalizePayment(
            result.payment ?? result
        ),

        nextAction: normalizeNextAction(
            result.nextAction
        ),

        idempotencyKey,

        message: normalizeText(
            result.message
        ),
    }
}

/* =========================================================
   PAYMENT CANCELLATION
   ========================================================= */

export async function cancelPayment(
    paymentId,
    payload = {},
    options = {}
) {
    ensureLivePayments()

    const id = requireId(
        paymentId,
        'Payment identifier'
    )

    const idempotencyKey =
        requireIdempotencyKey(
            options.idempotencyKey ??
            payload.idempotencyKey
        )

    const reason = normalizeText(
        payload.reason
    )

    if (reason.length > 500) {
        throw createError(
            'Cancellation reason is too long.',
            'INVALID_CANCELLATION_REASON'
        )
    }

    const response = await apiPost(
        ENDPOINTS.cancel(id),
        {
            reason,
        },
        await getMutationOptions(
            options,
            idempotencyKey
        )
    )

    const result = requireObject(response)

    const payment = normalizePayment(
        result.payment ?? result
    )

    if (payment.id !== id) {
        throw createError(
            'The cancellation response does not match the request.',
            'PAYMENT_RESPONSE_MISMATCH',
            502
        )
    }

    return {
        payment,

        cancellationRequested:
            result.cancellationRequested === true,

        message: normalizeText(
            result.message
        ),
    }
}

/* =========================================================
   ABORTABLE DELAY
   ========================================================= */

function createAbortError() {
    return new DOMException(
        'Payment status monitoring was cancelled.',
        'AbortError'
    )
}

function throwIfAborted(signal) {
    if (signal?.aborted) {
        throw createAbortError()
    }
}

function wait(milliseconds, signal) {
    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(createAbortError())
            return
        }

        let timeoutId

        function cleanup() {
            clearTimeout(timeoutId)

            signal?.removeEventListener(
                'abort',
                handleAbort
            )
        }

        function handleAbort() {
            cleanup()
            reject(createAbortError())
        }

        timeoutId = setTimeout(() => {
            cleanup()
            resolve()
        }, milliseconds)

        signal?.addEventListener(
            'abort',
            handleAbort,
            { once: true }
        )
    })
}

/* =========================================================
   PAYMENT STATUS MONITORING

   A polling timeout does not mean payment failed.
   The backend remains responsible for reconciliation.
   ========================================================= */

export async function pollPaymentStatus(
    paymentId,
    options = {}
) {
    ensureLivePayments()

    const id = requireId(
        paymentId,
        'Payment identifier'
    )

    const interval = normalizeInteger(
        options.interval,
        DEFAULT_POLL_INTERVAL,
        3000,
        60000
    )

    const timeout = normalizeInteger(
        options.timeout,
        DEFAULT_POLL_TIMEOUT,
        10000,
        300000
    )

    const controller = new AbortController()

    const externalSignal = options.signal

    let timedOut = false

    let lastPayment = null

    function handleExternalAbort() {
        controller.abort()
    }

    throwIfAborted(externalSignal)

    externalSignal?.addEventListener(
        'abort',
        handleExternalAbort,
        { once: true }
    )

    const timeoutId = setTimeout(() => {
        timedOut = true
        controller.abort()
    }, timeout)

    try {
        while (!controller.signal.aborted) {
            const payment = await getPaymentStatus(
                id,
                {
                    ...options,
                    signal: controller.signal,
                }
            )

            lastPayment = payment

            if (
                typeof options.onUpdate ===
                'function'
            ) {
                options.onUpdate(payment)
            }

            throwIfAborted(externalSignal)

            if (
                isTerminalPaymentStatus(payment)
            ) {
                return {
                    payment,

                    completed: true,

                    timedOut: false,

                    successful:
                        isPaymentSuccessful(
                            payment
                        ),
                }
            }

            await wait(
                interval,
                controller.signal
            )
        }

        return {
            payment: lastPayment,

            completed: false,

            timedOut,

            successful: false,
        }
    } catch (error) {
        if (externalSignal?.aborted) {
            throw createAbortError()
        }

        if (timedOut) {
            return {
                payment: lastPayment,

                completed: false,

                timedOut: true,

                successful: false,
            }
        }

        throw error
    } finally {
        clearTimeout(timeoutId)

        externalSignal?.removeEventListener(
            'abort',
            handleExternalAbort
        )
    }
}

/* =========================================================
   PAYMENT STATUS HELPERS
   ========================================================= */

export function getPaymentStatusLabel(status) {
    return (
        PAYMENT_STATUS_LABELS[
        normalizeStatus(status)
        ] ?? 'Unknown Payment Status'
    )
}

export function getPaymentMethodLabel(method) {
    return (
        PAYMENT_METHOD_LABELS[
        normalizeMethod(method)
        ] ?? 'Payment Method'
    )
}

export function isPaymentSuccessful(payment) {
    return (
        normalizeStatus(payment?.status) ===
        PAYMENT_STATUSES.PAID &&
        payment?.verified === true
    )
}

export function isPaymentPending(payment) {
    return [
        PAYMENT_STATUSES.UNPAID,
        PAYMENT_STATUSES.INITIATED,
        PAYMENT_STATUSES.PENDING,
        PAYMENT_STATUSES.PROCESSING,
        PAYMENT_STATUSES.AUTHORIZED,
    ].includes(
        normalizeStatus(payment?.status)
    )
}

export function isPaymentFailed(payment) {
    return (
        normalizeStatus(payment?.status) ===
        PAYMENT_STATUSES.FAILED
    )
}

export function isPaymentCancelled(payment) {
    return (
        normalizeStatus(payment?.status) ===
        PAYMENT_STATUSES.CANCELLED
    )
}

export function isPaymentExpired(payment) {
    return (
        normalizeStatus(payment?.status) ===
        PAYMENT_STATUSES.EXPIRED
    )
}

export function isPaymentRefunded(payment) {
    return (
        normalizeStatus(payment?.status) ===
        PAYMENT_STATUSES.REFUNDED
    )
}

export function isTerminalPaymentStatus(payment) {
    const status = normalizeStatus(
        typeof payment === 'string'
            ? payment
            : payment?.status
    )

    if (status === PAYMENT_STATUSES.PAID) {
        return (
            typeof payment === 'object' &&
            payment?.verified === true
        )
    }

    return TERMINAL_PAYMENT_STATUSES.has(
        status
    )
}

export function canRetryPayment(payment) {
    return (
        payment?.canRetry === true &&
        [
            PAYMENT_STATUSES.FAILED,
            PAYMENT_STATUSES.CANCELLED,
            PAYMENT_STATUSES.EXPIRED,
        ].includes(
            normalizeStatus(payment?.status)
        )
    )
}

export function canCancelPayment(payment) {
    return (
        payment?.canCancel === true &&
        isPaymentPending(payment)
    )
}

/* =========================================================
   PAYMENT OPTIONS
   ========================================================= */

export function getPaymentStatusOptions() {
    return Object.entries(
        PAYMENT_STATUS_LABELS
    ).map(([value, label]) => ({
        value,
        label,
    }))
}

export function getPaymentMethodOptions() {
    return Object.entries(
        PAYMENT_METHOD_LABELS
    ).map(([value, label]) => ({
        value,

        label,

        enabled:
            PAYMENTS_ENABLED &&
            CHECKOUT_ENABLED &&
            !USE_MOCK_DATA &&
            isPaymentMethodEnabled(value),
    }))
}

/* =========================================================
   PAYMENT SERVICE STATUS
   ========================================================= */

export function getPaymentsServiceStatus() {
    const available =
        PAYMENTS_ENABLED &&
        CHECKOUT_ENABLED &&
        !USE_MOCK_DATA

    return {
        mode: USE_MOCK_DATA
            ? 'mock'
            : 'api',

        isMock: USE_MOCK_DATA,

        paymentsEnabled:
            PAYMENTS_ENABLED,

        available,

        mpesaEnabled:
            available &&
            MPESA_ENABLED,

        cardPaymentsEnabled:
            available &&
            CARD_PAYMENTS_ENABLED,

        cashOnDeliveryEnabled:
            available &&
            CASH_ON_DELIVERY_ENABLED,

        currency: DEFAULT_CURRENCY,

        pollingInterval:
            DEFAULT_POLL_INTERVAL,

        pollingTimeout:
            DEFAULT_POLL_TIMEOUT,
    }
}

/* =========================================================
   PAYMENT ERROR MESSAGES
   ========================================================= */

export function getPaymentErrorMessage(error) {
    const code = error?.code

    const status = Number(
        error?.status ??
        error?.response?.status
    )

    switch (code) {
        case 'PAYMENTS_DISABLED':
        case 'CHECKOUT_DISABLED':
            return 'Payments are currently unavailable.'

        case 'MOCK_PAYMENTS_UNAVAILABLE':
            return 'Live payments are unavailable in preview mode.'

        case 'PAYMENT_METHOD_DISABLED':
        case 'PAYMENT_METHOD_UNAVAILABLE':
            return 'The selected payment method is unavailable.'

        case 'INVALID_PAYMENT_METHOD':
            return 'Select a supported payment method.'

        case 'ORDER_ALREADY_PAID':
            return 'This order has already been paid.'

        case 'ORDER_NOT_PAYABLE':
            return 'This order is not currently eligible for payment.'

        case 'PAYMENT_ALREADY_PENDING':
            return 'A payment is already pending for this order.'

        case 'PAYMENT_NOT_FOUND':
            return 'The requested payment could not be found.'

        case 'PAYMENT_EXPIRED':
            return 'This payment request has expired.'

        case 'PAYMENT_FAILED':
            return 'The payment could not be completed.'

        case 'PAYMENT_CANCELLED':
            return 'The payment was cancelled.'

        case 'PAYMENT_NOT_RETRYABLE':
            return 'This payment is not eligible for retry.'

        case 'PAYMENT_NOT_CANCELLABLE':
            return 'This payment can no longer be cancelled.'

        case 'PROVIDER_UNAVAILABLE':
            return 'The payment provider is temporarily unavailable.'

        case 'INVALID_PAYMENT_REDIRECT':
        case 'UNTRUSTED_PAYMENT_REDIRECT':
            return 'The secure payment page could not be opened.'

        case 'IDEMPOTENCY_CONFLICT':
            return 'This request conflicts with an earlier payment request.'

        case 'PAYMENT_RESPONSE_MISMATCH':
        case 'INVALID_PAYMENT_RESPONSE':
            return 'The payment response could not be verified.'

        case 'CSRF_TOKEN_UNAVAILABLE':
        case 'INVALID_CSRF_TOKEN':
            return 'Unable to initialize a secure payment request.'

        case 'VALIDATION_ERROR':
            return 'Please review your payment information.'

        default:
            break
    }

    if (status === 401) {
        return 'Your checkout session is no longer available.'
    }

    if (status === 403) {
        return 'You do not have permission to access this payment.'
    }

    if (status === 404) {
        return 'The requested payment information was not found.'
    }

    if (status === 429) {
        return 'Too many requests. Please try again shortly.'
    }

    return 'The payment request could not be confirmed. Check its status before trying again.'
}

/* =========================================================
   COMPATIBILITY ALIASES
   ========================================================= */

export const getPayment =
    getPaymentById

export const createPayment =
    initiatePayment

export const verifyPayment =
    getPaymentStatus

export const monitorPayment =
    pollPaymentStatus

export const getAvailablePaymentMethods =
    getPaymentMethods

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

const paymentsService = {
    PAYMENT_METHODS,

    PAYMENT_PROVIDERS,

    PAYMENT_STATUSES,

    getPaymentConfig,

    getPaymentMethods,

    getAvailablePaymentMethods,

    initiatePayment,

    createPayment,

    initiateMpesaPayment,

    initiateCardPayment,

    initiateCashOnDelivery,

    getPaymentById,

    getPayment,

    getPaymentStatus,

    verifyPayment,

    getOrderPayments,

    retryPayment,

    cancelPayment,

    pollPaymentStatus,

    monitorPayment,

    createPaymentIdempotencyKey,

    validateHostedPaymentUrl,

    getPaymentStatusLabel,

    getPaymentMethodLabel,

    isPaymentSuccessful,

    isPaymentPending,

    isPaymentFailed,

    isPaymentCancelled,

    isPaymentExpired,

    isPaymentRefunded,

    isTerminalPaymentStatus,

    canRetryPayment,

    canCancelPayment,

    getPaymentStatusOptions,

    getPaymentMethodOptions,

    getPaymentsServiceStatus,

    getPaymentErrorMessage,
}

export default paymentsService