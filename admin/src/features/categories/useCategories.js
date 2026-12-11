import {
    useCallback,
    useEffect,
    useState,
} from 'react'

import categoriesApi from './categories.api.js'
import { DEFAULT_FILTERS } from './categories.validation.js'

export default function useCategories() {
    const [filters, setFilters] = useState({
        ...DEFAULT_FILTERS,
    })

    const [page, setPage] = useState(1)
    const [limit, setLimit] = useState(25)
    const [revision, setRevision] = useState(0)

    const [state, setState] = useState({
        items: [],
        total: 0,
        loading: true,
        error: null,
    })

    useEffect(() => {
        const controller = new AbortController()
        let active = true

        const query = {
            page,
            limit,
            sort: filters.sort,
        }

        if (filters.search.trim()) {
            query.search = filters.search.trim()
        }

        if (filters.isActive !== '') {
            query.isActive = filters.isActive
        }

        setState({
            items: [],
            total: 0,
            loading: true,
            error: null,
        })

        categoriesApi.list(query, controller.signal)
            .then((result) => {
                if (!active) return

                const lastPage = Math.max(
                    1,
                    result.pagination.totalPages,
                )

                if (page > lastPage) {
                    setPage(lastPage)
                    return
                }

                setState({
                    items: result.items,
                    total: result.pagination.total,
                    loading: false,
                    error: null,
                })
            })
            .catch((error) => {
                if (!active || controller.signal.aborted) return

                setState({
                    items: [],
                    total: 0,
                    loading: false,
                    error,
                })
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [filters, page, limit, revision])

    const refresh = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    function applyFilters(next) {
        setPage(1)
        setFilters({ ...next })
    }

    function changePage(next) {
        const value = Number(next)

        if (!Number.isSafeInteger(value)) return

        setPage(Math.max(1, Math.min(10001, value)))
    }

    function changeLimit(next) {
        const value = Number(next)

        if (![10, 25, 50, 100].includes(value)) return

        setPage(1)
        setLimit(value)
    }

    return {
        ...state,
        filters,
        page,
        limit,
        refresh,
        applyFilters,
        changePage,
        changeLimit,
    }
}