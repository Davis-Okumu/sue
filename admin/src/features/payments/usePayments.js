import {
    useCallback,
    useEffect,
    useState,
} from 'react'

import paymentsApi from './payments.api.js'

import {
    DEFAULT_PAYMENT_FILTERS,
    assertPaymentList,
    assertPaymentOverview,
    assertPaymentRecord,
    getPaymentError,
    validatePaymentFilters,
} from './payments.utils.js'

function useResource(loader) {
    const [revision, setRevision] = useState(0)

    const [result, setResult] = useState({
        loader: null,
        revision: -1,
        data: null,
        loading: true,
        error: null,
    })

    useEffect(() => {
        const controller = new AbortController()
        let active = true

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((data) => {
                if (active && !controller.signal.aborted) {
                    setResult({
                        loader,
                        revision,
                        data,
                        loading: false,
                        error: null,
                    })
                }
            })
            .catch((error) => {
                if (active && !controller.signal.aborted) {
                    setResult({
                        loader,
                        revision,
                        data: null,
                        loading: false,
                        error: getPaymentError(error),
                    })
                }
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, revision])

    const retry = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    const current =
        result.loader === loader &&
        result.revision === revision

    return {
        data: current ? result.data : null,
        error: current ? result.error : null,
        loading: current ? result.loading : true,
        retry,
    }
}

export function usePayments() {
    const [filters, setFilters] = useState({
        ...DEFAULT_PAYMENT_FILTERS,
    })

    const [tab, setTab] = useState('payments')
    const [page, setPage] = useState(1)
    const [limit, setLimit] = useState(25)
    const [selectedId, setSelectedId] = useState(null)

    const {
        currency,
        createdFrom,
        createdTo,
    } = filters

    const loadOverview = useCallback(
        async (signal) => assertPaymentOverview(
            await paymentsApi.overview({
                currency,
                createdFrom,
                createdTo,
            }, signal),
        ),
        [currency, createdFrom, createdTo],
    )

    const loadList = useCallback(
        async (signal) => {
            const loader = tab === 'refunds'
                ? paymentsApi.refunds
                : paymentsApi.list

            return assertPaymentList(
                await loader(filters, page, limit, signal),
            )
        },
        [filters, page, limit, tab],
    )

    const loadDetails = useCallback(
        async (signal) => {
            if (!selectedId) return null

            const record = assertPaymentRecord(
                await paymentsApi.details(selectedId, signal),
            )

            if (record.id !== selectedId) {
                throw new Error(
                    'The returned payment identifier does not match.',
                )
            }

            return record
        },
        [selectedId],
    )

    const overview = useResource(loadOverview)
    const listing = useResource(loadList)
    const details = useResource(loadDetails)

    function applyFilters(nextFilters) {
        const errors = validatePaymentFilters(nextFilters)

        if (Object.keys(errors).length) {
            return errors
        }

        setFilters({ ...nextFilters })
        setPage(1)
        setSelectedId(null)

        return {}
    }

    function changeTab(nextTab) {
        if (!['payments', 'refunds'].includes(nextTab)) {
            return
        }

        setTab(nextTab)
        setPage(1)
        setSelectedId(null)
    }

    function changePage(nextPage) {
        if (
            Number.isSafeInteger(nextPage) &&
            nextPage >= 1
        ) {
            setPage(nextPage)
        }
    }

    function changeLimit(nextLimit) {
        if ([10, 25, 50, 100].includes(nextLimit)) {
            setLimit(nextLimit)
            setPage(1)
        }
    }

    function refresh() {
        overview.retry()
        listing.retry()

        if (selectedId) {
            details.retry()
        }
    }

    return {
        filters,
        tab,
        page,
        limit,
        selectedId,
        overview,
        listing,
        details,
        applyFilters,
        changeTab,
        changePage,
        changeLimit,
        selectPayment: setSelectedId,
        closePayment: () => setSelectedId(null),
        refresh,
    }
}

export default usePayments