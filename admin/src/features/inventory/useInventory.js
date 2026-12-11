import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'

import inventoryApi from './inventory.api.js'

import {
    INITIAL_FILTERS,
    getErrorMessage,
} from './inventory.utils.js'

export function useInventoryResource(loader, enabled = true) {
    const [state, setState] = useState({
        data: null,
        loading: enabled,
        error: null,
    })

    const [revision, setRevision] = useState(0)

    const reload = useCallback(() => {
        setRevision((current) => current + 1)
    }, [])

    useEffect(() => {
        if (!enabled) {
            setState({
                data: null,
                loading: false,
                error: null,
            })

            return undefined
        }

        const controller = new AbortController()
        let active = true

        setState({
            data: null,
            loading: true,
            error: null,
        })

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((data) => {
                if (!active || controller.signal.aborted) return

                if (!data || typeof data !== 'object') {
                    throw new Error('Invalid inventory response.')
                }

                setState({
                    data,
                    loading: false,
                    error: null,
                })
            })
            .catch((error) => {
                if (!active || controller.signal.aborted) return

                setState({
                    data: null,
                    loading: false,
                    error: getErrorMessage(error),
                })
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, enabled, revision])

    return {
        ...state,
        reload,
    }
}

export function useInventory() {
    const [filters, setFilters] = useState({
        ...INITIAL_FILTERS,
    })

    const overviewLoader = useCallback(
        (signal) =>
            inventoryApi.overview(
                {
                    lowStockThreshold: filters.lowStockThreshold,
                },
                { signal },
            ),
        [filters.lowStockThreshold],
    )

    const listLoader = useCallback(
        (signal) => inventoryApi.list(filters, { signal }),
        [filters],
    )

    const overview = useInventoryResource(overviewLoader)
    const listing = useInventoryResource(listLoader)

    const updateFilters = useCallback((changes) => {
        setFilters((current) => ({
            ...current,
            ...changes,
            page: changes.page ?? 1,
        }))
    }, [])

    const resetFilters = useCallback(() => {
        setFilters({ ...INITIAL_FILTERS })
    }, [])

    const reloadOverview = overview.reload
    const reloadListing = listing.reload

    const refresh = useCallback(() => {
        reloadOverview()
        reloadListing()
    }, [reloadOverview, reloadListing])

    return {
        filters,
        updateFilters,
        resetFilters,
        overview,
        listing,
        refresh,
    }
}

export function useStockMutation() {
    const [busy, setBusy] = useState(false)
    const lock = useRef(false)

    const submit = useCallback(async (bookId, operation) => {
        if (lock.current) {
            throw new Error('A stock operation is already in progress.')
        }

        lock.current = true
        setBusy(true)

        try {
            return await inventoryApi[operation.endpoint](
                bookId,
                operation.body,
            )
        } finally {
            lock.current = false
            setBusy(false)
        }
    }, [])

    return { busy, submit }
}
