import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    newsletterApi,
    NEWSLETTER_API_LIMITS,
    assertNewsletterId,
} from './newsletter.api.js'

import {
    createNewsletterFilters,
    createNewsletterPagination,
    createNewsletterExportOptions,
    getNewsletterErrorMessage,
    isNewsletterAbortError,
    getNewsletterExportContinuation,
    downloadNewsletterCsv,
} from './newsletter.utils.js'

import {
    buildNewsletterListQuery,
    buildNewsletterUnsubscribeRequest,
    buildNewsletterExportQuery,
    buildNewsletterNextExportQuery,
} from './newsletter.validation.js'

/* =========================================================
   SUE ADMIN - NEWSLETTER HOOKS
========================================================= */

const EMPTY_ITEMS = Object.freeze([])

/* =========================================================
   1. SHARED REQUEST HOOK
========================================================= */

function useNewsletterRequest(
    loader,
    enabled = true,
) {
    const [revision, setRevision] = useState(0)

    const identity = useMemo(
        () => ({
            loader,
            revision,
            enabled,
        }),
        [loader, revision, enabled],
    )

    const [state, setState] = useState({
        identity: null,
        data: null,
        error: null,
        loading: false,
    })

    const reload = useCallback(() => {
        setRevision((previous) => previous + 1)
    }, [])

    useEffect(() => {
        if (!enabled) {
            setState({
                identity,
                data: null,
                error: null,
                loading: false,
            })

            return undefined
        }

        const controller = new AbortController()

        let active = true

        setState({
            identity,
            data: null,
            error: null,
            loading: true,
        })

        async function execute() {
            try {
                const data = await loader(
                    controller.signal,
                )

                if (
                    active &&
                    !controller.signal.aborted
                ) {
                    setState({
                        identity,
                        data,
                        error: null,
                        loading: false,
                    })
                }
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setState({
                    identity,
                    data: null,
                    error: isNewsletterAbortError(error)
                        ? null
                        : error,
                    loading: false,
                })
            }
        }

        execute()

        return () => {
            active = false
            controller.abort()
        }
    }, [identity, loader, enabled])

    const current = state.identity === identity

    const data = enabled && current
        ? state.data
        : null

    const error = enabled && current
        ? state.error
        : null

    const loading = enabled &&
        (!current || state.loading)

    return {
        data,
        error,
        loading,

        ready:
            enabled &&
            current &&
            !loading &&
            !error &&
            data !== null,

        errorMessage: error
            ? getNewsletterErrorMessage(error)
            : '',

        reload,
    }
}

/* =========================================================
   2. OVERVIEW
========================================================= */

export function useNewsletterOverview(
    enabled = true,
) {
    const loader = useCallback(
        (signal) => newsletterApi.overview(signal),
        [],
    )

    const request = useNewsletterRequest(
        loader,
        enabled,
    )

    return {
        ...request,
        overview: request.data,
    }
}

/* =========================================================
   3. SUBSCRIBER FILTER MANAGEMENT

   Validate changes before committing React state.
========================================================= */

export function useNewsletterFilters() {
    const [filters, setFilters] = useState(
        createNewsletterFilters,
    )

    const filtersRef = useRef(filters)

    const commitFilters = useCallback((next) => {
        filtersRef.current = next
        setFilters(next)

        return next
    }, [])

    const updateFilters = useCallback((changes) => {
        if (
            !changes ||
            typeof changes !== 'object' ||
            Array.isArray(changes)
        ) {
            throw new Error('Invalid newsletter filter changes.')
        }

        const next = {
            ...filtersRef.current,
            ...changes,
            page: 1,
        }

        const query = buildNewsletterListQuery(next)

        return commitFilters({
            ...createNewsletterFilters(),
            ...query,
        })
    }, [commitFilters])

    const setPage = useCallback((value) => {
        const page = Number(value)

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            page > NEWSLETTER_API_LIMITS.maximumPage
        ) {
            return false
        }

        if (filtersRef.current.page === page) {
            return true
        }

        commitFilters({
            ...filtersRef.current,
            page,
        })

        return true
    }, [commitFilters])

    const setPageSize = useCallback((value) => {
        const pageSize = Number(value)

        if (
            !Number.isSafeInteger(pageSize) ||
            pageSize < 1 ||
            pageSize > NEWSLETTER_API_LIMITS.maximumPageSize
        ) {
            return false
        }

        commitFilters({
            ...filtersRef.current,
            page: 1,
            pageSize,
        })

        return true
    }, [commitFilters])

    const resetFilters = useCallback(() => {
        return commitFilters(
            createNewsletterFilters(),
        )
    }, [commitFilters])

    return {
        filters,
        updateFilters,
        setPage,
        setPageSize,
        resetFilters,
    }
}

/* =========================================================
   4. SUBSCRIBER LIST
========================================================= */

export function useNewsletterSubscribers(
    filters,
    enabled = true,
) {
    const filterKey = JSON.stringify(
        filters ?? createNewsletterFilters(),
    )

    const loader = useCallback(
        (signal) => {
            const query = buildNewsletterListQuery(
                JSON.parse(filterKey),
            )

            return newsletterApi.subscribers.list(
                query,
                signal,
            )
        },
        [filterKey],
    )

    const request = useNewsletterRequest(
        loader,
        enabled,
    )

    const emptyPagination = useMemo(
        () => createNewsletterPagination(
            filters?.page ?? 1,
            filters?.pageSize ??
                NEWSLETTER_API_LIMITS.defaultPageSize,
        ),
        [filters?.page, filters?.pageSize],
    )

    return {
        ...request,

        items: request.data?.items ?? EMPTY_ITEMS,

        pagination:
            request.data?.pagination ??
            emptyPagination,
    }
}

/* =========================================================
   5. INDIVIDUAL SUBSCRIBER
========================================================= */

export function useNewsletterSubscriber(
    subscriberId,
    enabled = true,
) {
    const loader = useCallback(
        (signal) => {
            const id = assertNewsletterId(subscriberId)

            return newsletterApi.subscribers.get(
                id,
                signal,
            )
        },
        [subscriberId],
    )

    const request = useNewsletterRequest(
        loader,
        enabled &&
            subscriberId !== null &&
            subscriberId !== undefined &&
            subscriberId !== '',
    )

    return {
        ...request,
        subscriber: request.data,
    }
}

/* =========================================================
   6. WELCOME EMAIL DELIVERY
========================================================= */

export function useNewsletterDelivery(
    subscriberId,
    enabled = true,
) {
    const loader = useCallback(
        (signal) => {
            const id = assertNewsletterId(subscriberId)

            return newsletterApi.subscribers.delivery(
                id,
                signal,
            )
        },
        [subscriberId],
    )

    const request = useNewsletterRequest(
        loader,
        enabled &&
            subscriberId !== null &&
            subscriberId !== undefined &&
            subscriberId !== '',
    )

    return {
        ...request,
        delivery: request.data,
    }
}

/* =========================================================
   7. SHARED MUTATION MANAGEMENT
========================================================= */

export function useNewsletterMutation() {
    const mounted = useRef(false)
    const running = useRef(false)

    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)

    useEffect(() => {
        mounted.current = true

        return () => {
            mounted.current = false
        }
    }, [])

    const clearError = useCallback(() => {
        if (mounted.current) {
            setError(null)
        }
    }, [])

    const execute = useCallback(async (operation) => {
        if (running.current) {
            throw new Error(
                'A newsletter operation is already in progress.',
            )
        }

        if (typeof operation !== 'function') {
            throw new Error(
                'Invalid newsletter operation.',
            )
        }

        running.current = true

        if (mounted.current) {
            setBusy(true)
            setError(null)
        }

        try {
            return await operation()
        } catch (failure) {
            if (mounted.current) {
                setError(failure)
            }

            throw failure
        } finally {
            running.current = false

            if (mounted.current) {
                setBusy(false)
            }
        }
    }, [])

    return {
        busy,
        error,

        errorMessage: error
            ? getNewsletterErrorMessage(error)
            : '',

        execute,
        clearError,
    }
}

/* =========================================================
   8. ADMINISTRATIVE UNSUBSCRIPTION
========================================================= */

export function useNewsletterSubscriberActions() {
    const mutation = useNewsletterMutation()

    const { execute } = mutation

    const unsubscribe = useCallback(
        (subscriber, confirmed = false) =>
            execute(async () => {
                const request =
                    buildNewsletterUnsubscribeRequest(
                        subscriber,
                        confirmed,
                    )

                return newsletterApi.subscribers.unsubscribe(
                    request.id,
                )
            }),
        [execute],
    )

    return {
        ...mutation,
        unsubscribe,
    }
}

/* =========================================================
   9. CSV EXPORT MANAGEMENT

   Keep the last successful batch available until a new
   batch has been retrieved successfully.

   Export files remain in temporary component memory.
========================================================= */

export function useNewsletterExport() {
    const mutation = useNewsletterMutation()

    const { execute, clearError } = mutation

    const mounted = useRef(false)
    const controllerRef = useRef(null)

    const lastResultRef = useRef(null)
    const downloadedRef = useRef(false)

    const [options, setOptions] = useState(
        createNewsletterExportOptions,
    )

    const [result, setResult] = useState(null)
    const [downloaded, setDownloaded] = useState(false)

    useEffect(() => {
        mounted.current = true

        return () => {
            mounted.current = false

            controllerRef.current?.abort()

            lastResultRef.current = null
            downloadedRef.current = false
        }
    }, [])

    const performExport = useCallback(
        (queryBuilder) => execute(async () => {
            const query = queryBuilder()

            const controller = new AbortController()

            controllerRef.current = controller

            try {
                const response =
                    await newsletterApi.subscribers.export(
                        query,
                        controller.signal,
                    )

                if (
                    controller.signal.aborted ||
                    !mounted.current
                ) {
                    throw new DOMException(
                        'Export cancelled.',
                        'AbortError',
                    )
                }

                const suffix = query.afterId
                    ? `after-${query.afterId}`
                    : 'first'

                const batch = {
                    ...response,

                    filename: response.filename.replace(
                        /\.csv$/iu,
                        `-${suffix}.csv`,
                    ),

                    requestedLimit: query.limit,

                    requestedAfterId:
                        query.afterId ?? null,
                }

                // Commit only after a successful response.
                lastResultRef.current = batch
                downloadedRef.current = false

                setResult(batch)
                setDownloaded(false)

                return batch
            } finally {
                if (
                    controllerRef.current === controller
                ) {
                    controllerRef.current = null
                }
            }
        }),
        [execute],
    )

    const startExport = useCallback(
        (requestedOptions = options) =>
            performExport(() =>
                buildNewsletterExportQuery({
                    limit: requestedOptions.limit,
                    afterId: '',
                }),
            ),
        [options, performExport],
    )

    const continueExport = useCallback(
        () => performExport(() => {
            const previous = lastResultRef.current

            if (!previous || !downloadedRef.current) {
                throw new Error(
                    'Download the current export batch before continuing.',
                )
            }

            return buildNewsletterNextExportQuery(
                previous,
                previous.requestedLimit,
            )
        }),
        [performExport],
    )

    const downloadCurrent = useCallback(() => {
        if (controllerRef.current) {
            throw new Error(
                'Wait for the current export request to finish.',
            )
        }

        const current = lastResultRef.current

        if (!current) {
            throw new Error(
                'Generate an export before downloading.',
            )
        }

        const filename = downloadNewsletterCsv(current)

        downloadedRef.current = true

        if (mounted.current) {
            setDownloaded(true)
        }

        return filename
    }, [])

    const cancel = useCallback(() => {
        controllerRef.current?.abort()
    }, [])

    const reset = useCallback(() => {
        if (controllerRef.current) {
            return false
        }

        lastResultRef.current = null
        downloadedRef.current = false

        setResult(null)
        setDownloaded(false)
        setOptions(createNewsletterExportOptions())

        clearError()

        return true
    }, [clearError])

    const continuation = useMemo(
        () => getNewsletterExportContinuation(result),
        [result],
    )

    return {
        ...mutation,

        options,
        setOptions,

        result,
        downloaded,

        continuation,

        canContinue:
            downloaded &&
            continuation.known &&
            continuation.hasMore === true &&
            !mutation.busy,

        startExport,
        continueExport,
        downloadCurrent,
        cancel,
        reset,
    }
}
