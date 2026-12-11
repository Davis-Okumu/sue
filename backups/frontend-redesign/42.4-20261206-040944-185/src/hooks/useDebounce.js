import {
    useEffect,
    useState,
} from 'react'

/* =========================================================
   SUE - REUSABLE DEBOUNCE HOOK
   ========================================================= */

const DEFAULT_DELAY = 350
const MAXIMUM_DELAY = 10000

function normalizeDelay(value) {
    if (
        typeof value !== 'number' ||
        !Number.isFinite(value)
    ) {
        return DEFAULT_DELAY
    }

    return Math.min(
        MAXIMUM_DELAY,
        Math.max(
            0,
            Math.trunc(value)
        )
    )
}

export function useDebounce(
    value,
    delay = DEFAULT_DELAY
) {
    const normalizedDelay =
        normalizeDelay(delay)

    const [
        debouncedValue,
        setDebouncedValue,
    ] = useState(
        () => value
    )

    useEffect(() => {
        const timeoutId = setTimeout(
            () => {
                setDebouncedValue(
                    () => value
                )
            },
            normalizedDelay
        )

        return () => {
            clearTimeout(timeoutId)
        }
    }, [
        value,
        normalizedDelay,
    ])

    return normalizedDelay === 0
        ? value
        : debouncedValue
}

export default useDebounce