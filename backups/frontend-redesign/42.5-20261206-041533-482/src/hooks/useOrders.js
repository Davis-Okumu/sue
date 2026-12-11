import {
    ordersConfig,
} from '../config/env.js'

import {
    useEffect,
    useState,
    useCallback,
} from 'react'

import {
    useOptionalAuth,
} from './useAuth.js'

import {
    getMyOrders,
    getOrderErrorMessage,
    getOrdersServiceStatus,
} from '../services/orders.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

const SERVICE_STATUS = getOrdersServiceStatus()

export default function useOrders({
    page = 1,
    limit = 10,
    search = '',
    status = '',
    paymentStatus = '',
    fulfilmentStatus = '',
    sort = 'newest',
    enabled = true,
} = {}) {
    const auth = useOptionalAuth()

    const [version, setVersion] = useState(0)

    const [resource, setResource] = useState(null)

    const authenticated =
        auth?.authAvailable === true &&
        auth?.isAuthenticated === true &&
        auth?.status === 'authenticated' &&
        auth?.isMock === false &&
        auth?.requiresEmailVerification !== true

    const identity = authenticated
        ? String(
            auth.customer?.id ??
            auth.customer?.publicId ??
            ''
        )
        : ''

    const available =
        enabled === true &&
        ordersConfig.historyEnabled &&
        SERVICE_STATUS.ordersEnabled === true &&
        SERVICE_STATUS.isMock === false &&
        authenticated &&
        Boolean(identity) &&
        !auth?.isInitializing

    const requestKey = JSON.stringify([
        identity,
        available,
        page,
        limit,
        search,
        status,
        paymentStatus,
        fulfilmentStatus,
        sort,
        version,
    ])

    useEffect(() => {
        if (!available) {
            return undefined
        }

        const controller = new AbortController()

        let active = true

        async function loadOrders() {
            try {
                const result = await getMyOrders(
                    {
                        page,
                        limit,
                        search,
                        status,
                        paymentStatus,
                        fulfilmentStatus,
                        sort,
                    },
                    {
                        signal: controller.signal,
                    }
                )

                if (!active || controller.signal.aborted) {
                    return
                }

                if (
                    result?.isMock !== false ||
                    !Array.isArray(result.items)
                ) {
                    throw new Error(
                        'Invalid order history response.'
                    )
                }

                setResource({
                    key: requestKey,
                    items: result.items,
                    pagination: result.pagination ?? null,
                    error: '',
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setResource({
                    key: requestKey,
                    items: [],
                    pagination: null,
                    error: getOrderErrorMessage(
                        error,
                        'Unable to load your orders.'
                    ),
                })
            }
        }

        loadOrders()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        available,
        requestKey,
        page,
        limit,
        search,
        status,
        paymentStatus,
        fulfilmentStatus,
        sort,
    ])

    const refresh = useCallback(() => {
        setVersion((current) => current + 1)
    }, [])

    const current =
        available &&
        resource?.key === requestKey
            ? resource
            : null

    const isLoading =
        enabled &&
        (
            auth?.isInitializing === true ||
            (available && !current)
        )

    return {
        orders: current?.items ?? [],

        pagination: current?.pagination ?? null,

        totalOrders:
            current?.pagination?.total ?? null,

        error: current?.error ?? '',

        isLoading,

        isAvailable: available,

        isAuthenticated: authenticated,

        isMock: SERVICE_STATUS.isMock,

        isEmpty:
            available &&
            Boolean(current) &&
            !current.error &&
            current.items.length === 0,

        refresh,
    }
}

export { useOrders }