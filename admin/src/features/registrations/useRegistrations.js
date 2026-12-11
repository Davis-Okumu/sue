import {
    useEffect,
    useRef,
    useState,
} from 'react'

import registrationsApi from './registrations.api.js'

export function useRegistrationResource(key, loader) {
    const loaderRef = useRef(loader)

    const [revision, setRevision] = useState(0)

    const [state, setState] = useState({
        key: null,
        revision: -1,
        data: null,
        loading: true,
        error: null,
    })

    useEffect(() => {
        loaderRef.current = loader
    }, [loader])

    useEffect(() => {
        if (key === null) return undefined

        const controller = new AbortController()
        let active = true

        setState({
            key,
            revision,
            data: null,
            loading: true,
            error: null,
        })

        Promise.resolve()
            .then(() => loaderRef.current(controller.signal))
            .then((data) => {
                if (!active || controller.signal.aborted) return

                setState({
                    key,
                    revision,
                    data,
                    loading: false,
                    error: null,
                })
            })
            .catch((error) => {
                if (!active || controller.signal.aborted) return

                setState({
                    key,
                    revision,
                    data: null,
                    loading: false,
                    error,
                })
            })

        return () => {
            active = false
            controller.abort()
        }
    }, [key, revision])

    const current = state.key === key && state.revision === revision

    return {
        data: current ? state.data : null,
        loading: key !== null && (!current || state.loading),
        error: current ? state.error : null,
        refresh: () => setRevision((value) => value + 1),
    }
}

export function useRegistrations(filters) {
    const list = useRegistrationResource(
        JSON.stringify(filters),
        (signal) => registrationsApi.list(filters, signal),
    )

    const overview = useRegistrationResource(
        `overview:${filters.programId}`,
        (signal) => registrationsApi.overview(
            filters.programId,
            signal,
        ),
    )

    return {
        list,
        overview,
        refresh() {
            list.refresh()
            overview.refresh()
        },
    }
}

export function useRegistrationDetails(id) {
    const details = useRegistrationResource(
        id ? `details:${id}` : null,
        (signal) => registrationsApi.get(id, signal),
    )

    const eligibilityPayments = useRegistrationResource(
        id ? `eligibility-payments:${id}` : null,
        (signal) => registrationsApi.payments(id, 1, 100, signal),
    )

    return {
        details,
        eligibilityPayments,
        refresh() {
            details.refresh()
            eligibilityPayments.refresh()
        },
    }
}
