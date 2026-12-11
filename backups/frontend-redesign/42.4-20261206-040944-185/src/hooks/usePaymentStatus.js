import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    getPaymentStatus,
    getPaymentErrorMessage,
    getPaymentsServiceStatus,
} from '../services/payments.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEFAULT_POLL_INTERVAL = 5000
const DEFAULT_POLL_TIMEOUT = 120000

const TERMINAL_STATUSES = new Set([
    'failed',
    'cancelled',
    'expired',
    'refunded',
    'partially_refunded',
])

const PENDING_STATUSES = new Set([
    'unpaid',
    'initiated',
    'pending',
    'processing',
    'authorized',
])

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function normalizeId(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    return String(value).trim()
}

function normalizeStatus(value) {
    return typeof value === 'string'
        ? value.trim().toLowerCase()
        : 'unknown'
}

function normalizeCurrency(value) {
    const currency =
        typeof value === 'string'
            ? value.trim().toUpperCase()
            : ''

    return /^[A-Z]{3}$/.test(currency)
        ? currency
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
        amount >= 0
        ? amount
        : null
}

function normalizeDuration(
    value,
    fallback,
    minimum,
    maximum
) {
    const duration = Number(value)

    if (!Number.isFinite(duration)) {
        return fallback
    }

    return Math.min(
        maximum,
        Math.max(minimum, duration)
    )
}

/* =========================================================
   PAYMENT VERIFICATION
   ========================================================= */

function matchesExpectedPayment(
    payment,
    expected
) {
    if (
        !payment ||
        typeof payment !== 'object'
    ) {
        return false
    }

    const paymentId = normalizeId(
        payment.id ??
        payment.paymentId
    )

    const orderId = normalizeId(
        payment.orderId
    )

    const amount = normalizeAmount(
        payment.amount
    )

    const currency = normalizeCurrency(
        payment.currency
    )

    return (
        Boolean(expected.paymentId) &&
        Boolean(expected.orderId) &&
        expected.amount !== null &&
        Boolean(expected.currency) &&
        paymentId === expected.paymentId &&
        orderId === expected.orderId &&
        amount === expected.amount &&
        currency === expected.currency
    )
}

function isVerifiedPayment(payment) {
    return (
        normalizeStatus(payment?.status) === 'paid' &&
        payment?.verified === true &&
        payment?.isMock !== true
    )
}

function isTerminalPayment(payment) {
    const status = normalizeStatus(
        payment?.status
    )

    return (
        TERMINAL_STATUSES.has(status) ||
        isVerifiedPayment(payment)
    )
}

/* =========================================================
   INITIAL STATE
   ========================================================= */

function createInitialState(key = '') {
    return {
        key,
        payment: null,
        error: null,
        isLoading: false,
        isPolling: false,
        timedOut: false,
        lastCheckedAt: null,
    }
}

/* =========================================================
   MAIN HOOK
   ========================================================= */

export function usePaymentStatus({
    paymentId,
    orderId,
    amount,
    currency,

    enabled = false,

    autoPoll = true,

    sandboxMode = true,

    sandboxAuthorized = false,

    pollInterval = DEFAULT_POLL_INTERVAL,

    pollTimeout = DEFAULT_POLL_TIMEOUT,
} = {}) {
    const expectedPayment = useMemo(
        () => ({
            paymentId: normalizeId(paymentId),
            orderId: normalizeId(orderId),
            amount: normalizeAmount(amount),
            currency: normalizeCurrency(currency),
        }),
        [
            paymentId,
            orderId,
            amount,
            currency,
        ]
    )

    const requestKey = JSON.stringify(
        expectedPayment
    )

    const interval = normalizeDuration(
        pollInterval,
        DEFAULT_POLL_INTERVAL,
        3000,
        30000
    )

    const timeout = normalizeDuration(
        pollTimeout,
        DEFAULT_POLL_TIMEOUT,
        10000,
        300000
    )

    const serviceStatus =
        getPaymentsServiceStatus()

    const available =
        enabled === true &&
        sandboxMode === true &&
        sandboxAuthorized === true &&
        serviceStatus?.isMock !== true &&
        Boolean(expectedPayment.paymentId) &&
        Boolean(expectedPayment.orderId) &&
        expectedPayment.amount !== null &&
        Boolean(expectedPayment.currency)

    const [state, setState] = useState(
        () => createInitialState()
    )

    const [requestVersion, setRequestVersion] =
        useState(0)

    /* =====================================================
       REFRESH
       ===================================================== */

    const refresh = useCallback(() => {
        if (!available) {
            return
        }

        setRequestVersion(
            (previous) => previous + 1
        )
    }, [available])

    /* =====================================================
       STATUS RETRIEVAL AND POLLING
       ===================================================== */

    useEffect(() => {
        if (!available) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true
        let pollTimer = null
        let deadlineTimer = null

        const startedAt = Date.now()

        function updateState(updates) {
            if (!active) {
                return
            }

            setState((previous) => ({
                ...(
                    previous.key === requestKey
                        ? previous
                        : createInitialState(requestKey)
                ),
                ...updates,
            }))
        }

        function clearTimers() {
            if (pollTimer !== null) {
                clearTimeout(pollTimer)
                pollTimer = null
            }

            if (deadlineTimer !== null) {
                clearTimeout(deadlineTimer)
                deadlineTimer = null
            }
        }

        function finish(updates = {}) {
            clearTimers()

            updateState({
                isLoading: false,
                isPolling: false,
                ...updates,
            })
        }

        async function checkStatus() {
            if (
                !active ||
                controller.signal.aborted
            ) {
                return
            }

            try {
                const response =
                    await getPaymentStatus(
                        expectedPayment.paymentId,
                        {
                            signal: controller.signal,
                        }
                    )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                const payment =
                    response?.payment ??
                    response

                if (
                    !matchesExpectedPayment(
                        payment,
                        expectedPayment
                    )
                ) {
                    finish({
                        payment: null,
                        error:
                            'Payment details do not match the current order.',
                        lastCheckedAt:
                            new Date().toISOString(),
                    })

                    return
                }

                updateState({
                    payment,
                    error: null,
                    isLoading: false,
                    lastCheckedAt:
                        new Date().toISOString(),
                })

                if (
                    isTerminalPayment(payment) ||
                    !autoPoll
                ) {
                    finish()
                    return
                }

                if (
                    Date.now() - startedAt >= timeout
                ) {
                    finish({
                        timedOut: true,
                    })

                    return
                }

                updateState({
                    isPolling: true,
                })

                pollTimer = setTimeout(
                    checkStatus,
                    interval
                )
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                finish({
                    error:
                        getPaymentErrorMessage(error) ||
                        'Unable to retrieve payment status.',
                })
            }
        }

        updateState({
            payment: null,
            error: null,
            isLoading: true,
            isPolling: autoPoll,
            timedOut: false,
            lastCheckedAt: null,
        })

        deadlineTimer = setTimeout(() => {
            controller.abort()

            finish({
                timedOut: true,
            })
        }, timeout)

        void checkStatus()

        return () => {
            active = false

            clearTimers()

            controller.abort()
        }
    }, [
        available,
        autoPoll,
        expectedPayment,
        interval,
        timeout,
        requestKey,
        requestVersion,
    ])

    /* =====================================================
       DERIVED STATE
       ===================================================== */

    const currentState =
        available &&
            state.key === requestKey
            ? state
            : createInitialState(requestKey)

    const payment = currentState.payment

    const status = normalizeStatus(
        payment?.status
    )

    const verified =
        available &&
        matchesExpectedPayment(
            payment,
            expectedPayment
        ) &&
        isVerifiedPayment(payment)

    const isPending =
        PENDING_STATUSES.has(status) ||
        (
            status === 'paid' &&
            !verified
        )

    const isFailed = status === 'failed'

    const isCancelled =
        status === 'cancelled'

    const isExpired =
        status === 'expired'

    const isRefunded = [
        'refunded',
        'partially_refunded',
    ].includes(status)

    return {
        payment,

        status,

        verified,

        available,

        isLoading:
            currentState.isLoading,

        isPolling:
            currentState.isPolling,

        isPending,

        isFailed,

        isCancelled,

        isExpired,

        isRefunded,

        isTerminal:
            isTerminalPayment(payment),

        timedOut:
            currentState.timedOut,

        error:
            currentState.error,

        lastCheckedAt:
            currentState.lastCheckedAt,

        refresh,
    }
}

export default usePaymentStatus