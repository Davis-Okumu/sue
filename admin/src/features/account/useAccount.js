import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'

import { accountApi } from './account.api.js'

import {
    accountErrorMessage,
} from './account.validation.js'

export function useAccountRequest(
    loader,
    requestKey,
    enabled = true,
) {
    const [revision, setRevision] = useState(0)

    const key = `${requestKey}:${revision}`

    const [state, setState] = useState({
        key: null,
        data: null,
        loading: true,
        error: null,
    })

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        const controller = new AbortController()
        let active = true

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((data) => {
                if (active) {
                    setState({
                        key,
                        data,
                        loading: false,
                        error: null,
                    })
                }
            })
            .catch((error) => {
                if (active && !controller.signal.aborted) {
                    setState({
                        key,
                        data: null,
                        loading: false,
                        error: accountErrorMessage(error),
                    })
                }
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, key, enabled])

    const reload = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    const current = enabled && state.key === key

    return {
        data: current ? state.data : null,
        loading: enabled && (!current || state.loading),
        error: current ? state.error : null,
        reload,
    }
}

export function useAccountOverview(enabled = true) {
    const loader = useCallback(
        (signal) => accountApi.overview(signal),
        [],
    )

    return useAccountRequest(
        loader,
        'account-overview',
        enabled,
    )
}

export function useAccountSessions(page, limit) {
    const loader = useCallback(
        (signal) => accountApi.sessions(
            { page, limit },
            signal,
        ),
        [page, limit],
    )

    return useAccountRequest(
        loader,
        `sessions:${page}:${limit}`,
    )
}

export function useAccountActivity(page, limit) {
    const loader = useCallback(
        (signal) => accountApi.activity(
            { page, limit },
            signal,
        ),
        [page, limit],
    )

    return useAccountRequest(
        loader,
        `activity:${page}:${limit}`,
    )
}

export function useAdministrators(filters) {
    const {
        page,
        limit,
        search,
        status,
    } = filters

    const loader = useCallback(
        (signal) => accountApi.administrators(
            { page, limit, search, status },
            signal,
        ),
        [page, limit, search, status],
    )

    return useAccountRequest(
        loader,
        JSON.stringify({ page, limit, search, status }),
    )
}

export function useAccountMutation() {
    const running = useRef(false)

    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)

    const execute = useCallback(async (operation) => {
        if (running.current) {
            return { ok: false }
        }

        running.current = true
        setBusy(true)
        setError(null)

        try {
            const data = await operation()

            return {
                ok: true,
                data,
            }
        } catch (failure) {
            setError(accountErrorMessage(failure))

            return {
                ok: false,
            }
        } finally {
            running.current = false
            setBusy(false)
        }
    }, [])

    const clearError = useCallback(() => {
        setError(null)
    }, [])

    return {
        busy,
        error,
        execute,
        clearError,
    }
}
