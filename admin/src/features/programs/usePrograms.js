import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'

import programsApi from './programs.api.js'

export function useProgramResource(loader, identity, enabled = true) {
    const [revision, setRevision] = useState(0)
    const [state, setState] = useState({
        identity: null,
        revision: -1,
        data: null,
        error: null,
        loading: false,
    })

    const refresh = useCallback(() => {
        setRevision(value => value + 1)
    }, [])

    useEffect(() => {
        if (!enabled) return undefined

        const controller = new AbortController()
        let current = true

        setState({
            identity,
            revision,
            data: null,
            error: null,
            loading: true,
        })

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then(data => {
                if (current && !controller.signal.aborted) {
                    setState({
                        identity,
                        revision,
                        data,
                        error: null,
                        loading: false,
                    })
                }
            })
            .catch(error => {
                if (current && !controller.signal.aborted) {
                    setState({
                        identity,
                        revision,
                        data: null,
                        error,
                        loading: false,
                    })
                }
            })

        return () => {
            current = false
            controller.abort()
        }
    }, [loader, identity, revision, enabled])

    const matches = (
        state.identity === identity &&
        state.revision === revision
    )

    return {
        data: enabled && matches ? state.data : null,
        error: enabled && matches ? state.error : null,
        loading: enabled && (!matches || state.loading),
        refresh,
    }
}

export function usePrograms(filters) {
    const identity = JSON.stringify(filters)

    const loader = useCallback(
        signal => programsApi.list(JSON.parse(identity), signal),
        [identity]
    )

    return useProgramResource(loader, identity)
}

export function useProgramsOverview() {
    return useProgramResource(programsApi.overview, 'overview')
}

export function useProgram(id) {
    const loader = useCallback(
        signal => programsApi.get(id, signal),
        [id]
    )

    return useProgramResource(loader, id, Boolean(id))
}

export function useProgramMutation(onSuccess, onUncertain) {
    const lock = useRef(false)
    const mounted = useRef(true)

    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)
    const [uncertain, setUncertain] = useState(false)

    useEffect(() => {
        mounted.current = true

        return () => {
            mounted.current = false
        }
    }, [])

    const execute = async operation => {
        if (lock.current || uncertain) return null

        lock.current = true
        setBusy(true)
        setError(null)

        let result

        try {
            result = await operation()
        } catch (failure) {
            const ambiguous = (
                failure?.retryable === true ||
                !failure?.status ||
                failure.status >= 500
            )

            if (mounted.current) {
                setError(failure)

                if (ambiguous) {
                    setUncertain(true)
                    onUncertain?.()
                }
            }

            return null
        } finally {
            lock.current = false

            if (mounted.current) setBusy(false)
        }

        if (mounted.current) onSuccess?.(result)

        return result
    }

    return {
        execute,
        busy,
        error,
        uncertain,
    }
}
