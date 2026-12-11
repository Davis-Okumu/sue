import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'

import { blogCategoriesApi } from './blog.api.js'
import { errorMessage, uncertainMutation } from './blog.utils.js'

export function useBlogResource(loader, enabled = true) {
    const [version, setVersion] = useState(0)
    const [state, setState] = useState({
        data: null,
        error: null,
        loading: true,
        loader: null,
        version: -1,
    })

    const refresh = useCallback(() => {
        setVersion((value) => value + 1)
    }, [])

    useEffect(() => {
        if (!enabled) return undefined

        const controller = new AbortController()
        let active = true

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((data) => {
                if (active) {
                    setState({
                        data,
                        error: null,
                        loading: false,
                        loader,
                        version,
                    })
                }
            })
            .catch((error) => {
                if (active && !controller.signal.aborted) {
                    setState({
                        data: null,
                        error,
                        loading: false,
                        loader,
                        version,
                    })
                }
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, enabled, version])

    const current =
        enabled &&
        state.loader === loader &&
        state.version === version

    return {
        data: current ? state.data : null,
        error: current ? state.error : null,
        loading: enabled && (!current || state.loading),
        refresh,
    }
}

export function useBlogCategories() {
    const loader = useCallback(async (signal) => {
        const items = []
        let page = 1

        while (page <= 100) {
            const result = await blogCategoriesApi.list({
                page,
                limit: 100,
                sort: 'name_asc',
            }, signal)

            items.push(...result.items)

            if (page >= result.pagination.totalPages) {
                return items
            }

            page += 1
        }

        throw new Error('Category selector exceeds its supported record limit.')
    }, [])

    return useBlogResource(loader)
}

export function useBlogMutation(onSuccess) {
    const lock = useRef(false)
    const mounted = useRef(true)

    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [uncertain, setUncertain] = useState(false)

    useEffect(() => {
        mounted.current = true

        return () => {
            mounted.current = false
        }
    }, [])

    const run = async (operation) => {
        if (lock.current || uncertain) return false

        lock.current = true
        setBusy(true)
        setError('')

        let result

        try {
            result = await operation()
        } catch (failure) {
            if (mounted.current) {
                setError(errorMessage(failure))
                setUncertain(uncertainMutation(failure))
            }

            return false
        } finally {
            lock.current = false

            if (mounted.current) {
                setBusy(false)
            }
        }

        if (mounted.current) {
            onSuccess?.(result)
        }

        return true
    }

    return {
        run,
        busy,
        error,
        uncertain,
    }
}