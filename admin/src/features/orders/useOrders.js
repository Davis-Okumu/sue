import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import ordersApi from './orders.api.js'

import {
    DEFAULT_ORDER_FILTERS,
    buildOrderQuery,
    getOrdersError,
    requireObject,
    validateOrderListResponse,
    validateOrderDetails,
    validateOrderRelatedResponse,
} from './orders.utils.js'

const INITIAL_RESOURCE = {
    data: null,
    loading: false,
    error: null,
}

function useResource(loader, enabled = true) {
    const [revision, setRevision] = useState(0)

    const [state, setState] = useState({
        ...INITIAL_RESOURCE,
        loader: null,
        revision: -1,
    })

    const refresh = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        const controller = new AbortController()
        let active = true

        setState({
            data: null,
            loading: true,
            error: null,
            loader,
            revision,
        })

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((data) => {
                if (active && !controller.signal.aborted) {
                    setState({
                        data,
                        loading: false,
                        error: null,
                        loader,
                        revision,
                    })
                }
            })
            .catch((error) => {
                if (active && !controller.signal.aborted) {
                    setState({
                        data: null,
                        loading: false,
                        error: getOrdersError(error),
                        loader,
                        revision,
                    })
                }
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, enabled, revision])

    if (!enabled) {
        return {
            ...INITIAL_RESOURCE,
            refresh,
        }
    }

    if (
        state.loader !== loader ||
        state.revision !== revision
    ) {
        return {
            ...INITIAL_RESOURCE,
            loading: true,
            refresh,
        }
    }

    return {
        data: state.data,
        loading: state.loading,
        error: state.error,
        refresh,
    }
}

export default function useOrders() {
    const [filters, setFilters] = useState({
        ...DEFAULT_ORDER_FILTERS,
    })

    const [selectedId, setSelectedId] = useState(null)

    const query = useMemo(
        () => buildOrderQuery(filters),
        [filters],
    )

    const loadOverview = useCallback(
        async (signal) => requireObject(
            await ordersApi.overview({ signal }),
        ),
        [],
    )

    const loadList = useCallback(
        async (signal) => validateOrderListResponse(
            await ordersApi.list(query, { signal }),
        ),
        [query],
    )

    const loadDetails = useCallback(
        async (signal) => validateOrderDetails(
            await ordersApi.get(selectedId, { signal }),
            selectedId,
        ),
        [selectedId],
    )

    const loadPayments = useCallback(
        async (signal) => validateOrderRelatedResponse(
            await ordersApi.payments(selectedId, { signal }),
            selectedId,
            'payments',
        ),
        [selectedId],
    )

    const loadInventory = useCallback(
        async (signal) => validateOrderRelatedResponse(
            await ordersApi.inventory(selectedId, { signal }),
            selectedId,
            'reservations',
        ),
        [selectedId],
    )

    const overview = useResource(loadOverview)
    const list = useResource(loadList)

    const details = useResource(
        loadDetails,
        selectedId !== null,
    )

    const payments = useResource(
        loadPayments,
        selectedId !== null,
    )

    const inventory = useResource(
        loadInventory,
        selectedId !== null,
    )

    const applyFilters = useCallback((next) => {
        setFilters((previous) => ({
            ...previous,
            ...next,
            page: 1,
        }))
    }, [])

    const resetFilters = useCallback(() => {
        setFilters({ ...DEFAULT_ORDER_FILTERS })
    }, [])

    const setPage = useCallback((page) => {
        setFilters((previous) => ({
            ...previous,
            page,
        }))
    }, [])

    const setPageSize = useCallback((limit) => {
        setFilters((previous) => ({
            ...previous,
            limit,
            page: 1,
        }))
    }, [])

    const selectOrder = useCallback((id) => {
        setSelectedId(String(id))
    }, [])

    const closeOrder = useCallback(() => {
        setSelectedId(null)
    }, [])

    function refreshAll() {
        overview.refresh()
        list.refresh()

        if (selectedId !== null) {
            details.refresh()
            payments.refresh()
            inventory.refresh()
        }
    }

    return {
        filters,
        selectedId,
        overview,
        list,
        details,
        payments,
        inventory,
        applyFilters,
        resetFilters,
        setPage,
        setPageSize,
        selectOrder,
        closeOrder,
        refreshAll,
    }
}
