import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'

import settingsApi from './settings.api.js'

function useSettingsRequest(loader, key, enabled = true) {
    const [version, setVersion] = useState(0)

    const requestKey = `${key}:${version}`

    const [state, setState] = useState({
        key: null,
        data: null,
        error: null,
        loading: false,
    })

    useEffect(() => {
        if (!enabled) return undefined

        const controller = new AbortController()
        let active = true

        setState({
            key: requestKey,
            data: null,
            error: null,
            loading: true,
        })

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((data) => {
                if (active) {
                    setState({
                        key: requestKey,
                        data,
                        error: null,
                        loading: false,
                    })
                }
            })
            .catch((error) => {
                if (active && !controller.signal.aborted) {
                    setState({
                        key: requestKey,
                        data: null,
                        error,
                        loading: false,
                    })
                }
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, requestKey, enabled])

    const reload = useCallback(() => {
        setVersion((value) => value + 1)
    }, [])

    if (!enabled) {
        return {
            data: null,
            error: null,
            loading: false,
            reload,
        }
    }

    if (state.key !== requestKey) {
        return {
            data: null,
            error: null,
            loading: true,
            reload,
        }
    }

    return { ...state, reload }
}

export function useSettingsConfiguration(enabled = true) {
    return useSettingsRequest(
        settingsApi.configuration,
        'configuration',
        enabled,
    )
}

export function useSettingsOverview(enabled = true) {
    return useSettingsRequest(
        settingsApi.overview,
        'overview',
        enabled,
    )
}

export function useSettingsHistory(filters, enabled = true) {
    const section = filters.section || ''
    const page = filters.page
    const limit = filters.limit

    const loader = useCallback(
        (signal) => settingsApi.history(
            { section, page, limit },
            signal,
        ),
        [section, page, limit],
    )

    return useSettingsRequest(
        loader,
        `history:${section}:${page}:${limit}`,
        enabled,
    )
}

export function useSettingsMutation() {
    const pending = useRef(false)
    const mounted = useRef(false)

    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)

    useEffect(() => {
        mounted.current = true

        return () => {
            mounted.current = false
        }
    }, [])

    const execute = useCallback(async (operation) => {
        if (pending.current) {
            throw new Error('A settings update is already running.')
        }

        pending.current = true
        setBusy(true)
        setError(null)

        try {
            return await operation()
        } catch (requestError) {
            if (mounted.current) {
                setError(requestError)
            }

            throw requestError
        } finally {
            pending.current = false

            if (mounted.current) {
                setBusy(false)
            }
        }
    }, [])

    const clearError = useCallback(() => {
        setError(null)
    }, [])

    return { busy, error, execute, clearError }
}
