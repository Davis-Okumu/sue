import {
    useCallback,
    useEffect,
    useState,
} from 'react'

import dashboardApi from './dashboard.api.js'

import {
    getDashboardError,
} from './dashboard.utils.js'

function useResource(loader, refreshVersion) {
    const [retryVersion, setRetryVersion] = useState(0)

    const [state, setState] = useState({
        data: null,
        loading: true,
        error: null,
        loadedAt: null,
        loader: null,
        refreshVersion: -1,
        retryVersion: -1,
    })

    useEffect(() => {
        const controller = new AbortController()
        let active = true

        const identity = {
            loader,
            refreshVersion,
            retryVersion,
        }

        setState({
            ...identity,
            data: null,
            loading: true,
            error: null,
            loadedAt: null,
        })

        async function load() {
            try {
                const result = await loader(controller.signal)

                if (
                    !result
                    || typeof result !== 'object'
                    || Array.isArray(result)
                ) {
                    throw new Error('Invalid dashboard response.')
                }

                if (active && !controller.signal.aborted) {
                    setState({
                        ...identity,
                        data: result,
                        loading: false,
                        error: null,
                        loadedAt: new Date().toISOString(),
                    })
                }
            } catch (error) {
                if (active && !controller.signal.aborted) {
                    setState({
                        ...identity,
                        data: null,
                        loading: false,
                        error: getDashboardError(error),
                        loadedAt: null,
                    })
                }
            }
        }

        load()

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, refreshVersion, retryVersion])

    const retry = useCallback(() => {
        setRetryVersion((value) => value + 1)
    }, [])

    const current =
        state.loader === loader
        && state.refreshVersion === refreshVersion
        && state.retryVersion === retryVersion

    return {
        data: current ? state.data : null,
        loading: current ? state.loading : true,
        error: current ? state.error : null,
        loadedAt: current ? state.loadedAt : null,
        retry,
    }
}

export default function useDashboard() {
    const [period, setPeriod] = useState('30d')
    const [threshold, setThreshold] = useState(5)
    const [refreshVersion, setRefreshVersion] = useState(0)

    const loadOverview = useCallback(
        (signal) => dashboardApi.overview({
            threshold,
            signal,
        }),
        [threshold],
    )

    const loadSales = useCallback(
        (signal) => dashboardApi.sales({
            period,
            signal,
        }),
        [period],
    )

    const loadRecentOrders = useCallback(
        (signal) => dashboardApi.recentOrders({
            limit: 10,
            signal,
        }),
        [],
    )

    const loadTopBooks = useCallback(
        (signal) => dashboardApi.topBooks({
            period,
            limit: 5,
            signal,
        }),
        [period],
    )

    const loadAlerts = useCallback(
        (signal) => dashboardApi.alerts({
            threshold,
            limit: 10,
            signal,
        }),
        [threshold],
    )

    const overview = useResource(
        loadOverview,
        refreshVersion,
    )

    const sales = useResource(
        loadSales,
        refreshVersion,
    )

    const recentOrders = useResource(
        loadRecentOrders,
        refreshVersion,
    )

    const topBooks = useResource(
        loadTopBooks,
        refreshVersion,
    )

    const alerts = useResource(
        loadAlerts,
        refreshVersion,
    )

    const resources = [
        overview,
        sales,
        recentOrders,
        topBooks,
        alerts,
    ]

    const loading = resources.some(
        (resource) => resource.loading,
    )

    const hasErrors = resources.some(
        (resource) => Boolean(resource.error),
    )

    const refresh = useCallback(() => {
        setRefreshVersion((value) => value + 1)
    }, [])

    return {
        period,
        setPeriod,
        threshold,
        setThreshold,
        overview,
        sales,
        recentOrders,
        topBooks,
        alerts,
        loading,
        hasErrors,
        refresh,
    }
}