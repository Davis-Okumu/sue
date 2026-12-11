import { useCallback, useEffect, useRef, useState } from 'react'

export function useCouponResource(loader, enabled = true) {
    const [data, setData] = useState(null)
    const [error, setError] = useState(null)
    const [loading, setLoading] = useState(enabled)
    const [revision, setRevision] = useState(0)

    const refresh = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    useEffect(() => {
        if (!enabled) {
            setLoading(false)
            return
        }

        const controller = new AbortController()
        let active = true

        setLoading(true)
        setError(null)
        setData(null)

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((result) => {
                if (active) setData(result)
            })
            .catch((requestError) => {
                if (active && requestError?.name !== 'AbortError') {
                    setError(requestError)
                }
            })
            .finally(() => {
                if (active) setLoading(false)
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [loader, enabled, revision])

    return { data, error, loading, refresh }
}

export function useCouponMutation() {
    const pending = useRef(false)
    const [busy, setBusy] = useState(false)

    async function execute(operation) {
        if (pending.current) {
            throw new Error('An operation is already in progress.')
        }

        pending.current = true
        setBusy(true)

        try {
            return await operation()
        } finally {
            pending.current = false
            setBusy(false)
        }
    }

    return { busy, execute }
}