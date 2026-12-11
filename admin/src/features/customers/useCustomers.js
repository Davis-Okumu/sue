import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'

import customersApi from './customers.api.js'

import {
    assertCollection,
    assertObject,
    assertProfile,
    customerError,
} from './customers.utils.js'

export function useCustomerResource(loader, enabled = true) {
    const [revision, setRevision] = useState(0)
    const generation = useRef(0)

    const [state, setState] = useState({
        loader: null,
        revision: -1,
        data: null,
        loading: true,
        error: null,
    })

    const refresh = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    useEffect(() => {
        const current = ++generation.current

        if (!enabled) {
            return undefined
        }

        const controller = new AbortController()

        setState({
            loader,
            revision,
            data: null,
            loading: true,
            error: null,
        })

        Promise.resolve()
            .then(() => loader(controller.signal))
            .then((data) => {
                if (
                    controller.signal.aborted
                    || generation.current !== current
                ) {
                    return
                }

                setState({
                    loader,
                    revision,
                    data,
                    loading: false,
                    error: null,
                })
            })
            .catch((error) => {
                if (
                    controller.signal.aborted
                    || generation.current !== current
                ) {
                    return
                }

                setState({
                    loader,
                    revision,
                    data: null,
                    loading: false,
                    error: customerError(error),
                })
            })

        return () => controller.abort()
    }, [loader, enabled, revision])

    const current =
        enabled
        && state.loader === loader
        && state.revision === revision

    return {
        data: current ? state.data : null,
        loading: enabled && (!current || state.loading),
        error: current ? state.error : null,
        refresh,
    }
}

export function useCustomersOverview() {
    const loader = useCallback(
        async (signal) => assertObject(
            await customersApi.overview(signal),
        ),
        [],
    )

    return useCustomerResource(loader)
}

export function useCustomers(filters, page, limit) {
    const loader = useCallback(
        async (signal) => assertCollection(
            await customersApi.list(filters, page, limit, signal),
        ),
        [filters, page, limit],
    )

    return useCustomerResource(loader)
}

export function useCustomerDetails(id) {
    const loader = useCallback(
        async (signal) => assertProfile(
            await customersApi.details(id, signal),
            id,
        ),
        [id],
    )

    return useCustomerResource(loader, Boolean(id))
}

export function useCustomerHistory(id, type, page, limit) {
    const loader = useCallback(
        async (signal) => {
            if (!['orders', 'payments', 'registrations'].includes(type)) {
                throw new Error('Invalid customer history type.')
            }

            return assertCollection(
                await customersApi[type](id, page, limit, signal),
            )
        },
        [id, type, page, limit],
    )

    return useCustomerResource(loader, Boolean(id))
}