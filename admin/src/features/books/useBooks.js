import { useCallback, useEffect, useState } from 'react'

import booksApi from './books.api.js'
import {
    DEFAULT_FILTERS,
    buildBooksQuery,
} from './books.utils.js'

export default function useBooks() {
    const [filters, setFilters] = useState({ ...DEFAULT_FILTERS })
    const [page, setPage] = useState(1)
    const [limit, setLimit] = useState(25)
    const [revision, setRevision] = useState(0)
    const [categoryRevision, setCategoryRevision] = useState(0)

    const [listing, setListing] = useState({
        items: [],
        total: 0,
        loading: true,
        error: null,
    })

    const [categoryState, setCategoryState] = useState({
        items: [],
        loading: true,
        error: null,
    })

    useEffect(() => {
        const controller = new AbortController()
        let active = true

        setListing({
            items: [],
            total: 0,
            loading: true,
            error: null,
        })

        booksApi.list(
            buildBooksQuery(filters, page, limit),
            controller.signal,
        ).then((result) => {
            if (!active) return

            const lastPage = Math.max(
                1,
                result.pagination.totalPages,
            )

            if (page > lastPage) {
                setPage(lastPage)
                return
            }

            setListing({
                items: result.items,
                total: result.pagination.total,
                loading: false,
                error: null,
            })
        }).catch((error) => {
            if (!active || controller.signal.aborted) return

            setListing({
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

    useEffect(() => {
        const controller = new AbortController()
        let active = true

        setCategoryState({
            items: [],
            loading: true,
            error: null,
        })

        booksApi.categories(controller.signal)
            .then((items) => {
                if (!active) return

                setCategoryState({
                    items,
                    loading: false,
                    error: null,
                })
            })
            .catch((error) => {
                if (!active || controller.signal.aborted) return

                setCategoryState({
                    items: [],
                    loading: false,
                    error,
                })
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [categoryRevision])

    const refresh = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    const refreshCategories = useCallback(() => {
        setCategoryRevision((value) => value + 1)
    }, [])

    function applyFilters(next) {
        setPage(1)
        setFilters({ ...next })
    }

    function changePage(next) {
        setPage(Math.max(1, Math.min(10001, Number(next) || 1)))
    }

    function changeLimit(next) {
        setPage(1)
        setLimit(Number(next))
    }

    return {
        filters,
        page,
        limit,
        ...listing,
        categories: categoryState.items,
        categoriesLoading: categoryState.loading,
        categoriesError: categoryState.error,
        applyFilters,
        changePage,
        changeLimit,
        refresh,
        refreshCategories,
    }
}