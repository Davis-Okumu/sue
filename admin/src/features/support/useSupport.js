import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react'

import supportApi from './support.api.js'

import {
    assertSupportResource,
    createSupportFilters,
    createEmptyPagination,
    getSupportErrorMessage,
    isSupportAbortError,
} from './support.utils.js'

import {
    buildSupportPayload,
    buildSupportUpdatePayload,
    buildMessageStatusPayload,
    validateArticleStatus,
} from './support.validation.js'

/* =========================================================
   SHARED ASYNCHRONOUS RESOURCE HOOK
========================================================= */

function useSupportRequest(
    loader,
    enabled = true,
) {
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(enabled)
    const [error, setError] = useState(null)
    const [revision, setRevision] = useState(0)

    const reload = useCallback(() => {
        setRevision((value) => value + 1)
    }, [])

    useEffect(() => {
        if (!enabled) {
            setData(null)
            setLoading(false)
            setError(null)
            return undefined
        }

        const controller = new AbortController()
        let active = true

        setLoading(true)
        setError(null)
        setData(null)

        async function execute() {
            try {
                const result = await loader(
                    controller.signal,
                )

                if (
                    active &&
                    !controller.signal.aborted
                ) {
                    setData(result)
                }
            } catch (requestError) {
                if (
                    active &&
                    !controller.signal.aborted &&
                    !isSupportAbortError(requestError)
                ) {
                    setError(requestError)
                }
            } finally {
                if (
                    active &&
                    !controller.signal.aborted
                ) {
                    setLoading(false)
                }
            }
        }

        execute()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        loader,
        enabled,
        revision,
    ])

    return {
        data,
        loading,
        error,

        errorMessage: error
            ? getSupportErrorMessage(error)
            : '',

        reload,
    }
}

/* =========================================================
   SUPPORT OVERVIEW
========================================================= */

export function useSupportOverview(
    enabled = true,
) {
    const loader = useCallback(
        (signal) => supportApi.overview(signal),
        [],
    )

    const request = useSupportRequest(
        loader,
        enabled,
    )

    return {
        ...request,
        overview: request.data,
    }
}

/* =========================================================
   PAGINATED SUPPORT COLLECTIONS
========================================================= */

export function useSupportList(
    resource,
    filters,
    enabled = true,
) {
    assertSupportResource(resource)

    const filterKey = JSON.stringify(
        filters ?? createSupportFilters(resource),
    )

    const loader = useCallback(
        (signal) => {
            const query = JSON.parse(filterKey)

            return supportApi[resource].list(
                query,
                signal,
            )
        },
        [
            resource,
            filterKey,
        ],
    )

    const request = useSupportRequest(
        loader,
        enabled,
    )

    return {
        ...request,

        items: request.data?.items ?? [],

        pagination:
            request.data?.pagination ??
            createEmptyPagination(
                filters?.limit ?? 25,
            ),
    }
}

/* =========================================================
   RESOURCE FILTER MANAGEMENT
========================================================= */

export function useSupportFilters(resource) {
    assertSupportResource(resource)

    const [state, setState] = useState(() => ({
        resource,
        filters: createSupportFilters(resource),
    }))

    const filters =
        state.resource === resource
            ? state.filters
            : createSupportFilters(resource)

    const updateFilters = useCallback(
        (changes) => {
            setState((previous) => {
                const current =
                    previous.resource === resource
                        ? previous.filters
                        : createSupportFilters(resource)

                const patch =
                    typeof changes === 'function'
                        ? changes(current)
                        : changes

                const allowed = createSupportFilters(
                    resource,
                )

                const accepted = Object.fromEntries(
                    Object.entries(patch ?? {})
                        .filter(([key]) =>
                            Object.hasOwn(allowed, key),
                        ),
                )

                return {
                    resource,

                    filters: {
                        ...current,
                        ...accepted,

                        page: Object.hasOwn(
                            accepted,
                            'page',
                        )
                            ? accepted.page
                            : 1,
                    },
                }
            })
        },
        [resource],
    )

    const setPage = useCallback(
        (page) => {
            if (
                Number.isInteger(page) &&
                page >= 1 &&
                page <= 100000
            ) {
                updateFilters({ page })
            }
        },
        [updateFilters],
    )

    const setPageSize = useCallback(
        (limit) => {
            const size = Number(limit)

            if (
                Number.isInteger(size) &&
                size >= 1 &&
                size <= 100
            ) {
                updateFilters({
                    limit: size,
                    page: 1,
                })
            }
        },
        [updateFilters],
    )

    const resetFilters = useCallback(() => {
        setState({
            resource,
            filters: createSupportFilters(resource),
        })
    }, [resource])

    return {
        filters,
        updateFilters,
        setPage,
        setPageSize,
        resetFilters,
    }
}

/* =========================================================
   INDIVIDUAL SUPPORT RECORD
========================================================= */

export function useSupportRecord(
    resource,
    id,
    enabled = true,
) {
    assertSupportResource(resource)

    const recordId =
        id === undefined ||
        id === null ||
        id === ''
            ? null
            : String(id)

    const loader = useCallback(
        (signal) => supportApi[resource].get(
            recordId,
            signal,
        ),
        [
            resource,
            recordId,
        ],
    )

    const request = useSupportRequest(
        loader,
        enabled && recordId !== null,
    )

    return {
        ...request,
        record: request.data,
    }
}

/* =========================================================
   ADMINISTRATIVE MUTATION HOOK

   Prevents concurrent submissions from the same hook.
   Does not assume that cancelling a client request
   reverses a server-side mutation.
========================================================= */

export function useSupportMutation() {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)

    const mountedRef = useRef(false)
    const busyRef = useRef(false)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    const clearError = useCallback(() => {
        setError(null)
    }, [])

    const execute = useCallback(async (operation) => {
        if (typeof operation !== 'function') {
            throw new Error(
                'A support operation is required.',
            )
        }

        if (busyRef.current) {
            throw new Error(
                'Another support operation is in progress.',
            )
        }

        busyRef.current = true

        if (mountedRef.current) {
            setBusy(true)
            setError(null)
        }

        try {
            return await operation()
        } catch (mutationError) {
            if (mountedRef.current) {
                setError(mutationError)
            }

            throw mutationError
        } finally {
            busyRef.current = false

            if (mountedRef.current) {
                setBusy(false)
            }
        }
    }, [])

    return {
        busy,
        error,

        errorMessage: error
            ? getSupportErrorMessage(error)
            : '',

        execute,
        clearError,
    }
}

/* =========================================================
   CUSTOMER MESSAGE MANAGEMENT
========================================================= */

export function useSupportMessageActions() {
    const mutation = useSupportMutation()
    const { execute } = mutation

    const changeStatus = useCallback(
        (record, status) => execute(() => {
            if (!record?.id) {
                throw new Error(
                    'A customer message is required.',
                )
            }

            const body = buildMessageStatusPayload(
                record.status,
                status,
            )

            return supportApi.messages.status(
                record.id,
                body,
            )
        }),
        [execute],
    )

    return {
        ...mutation,
        changeStatus,
    }
}

/* =========================================================
   EDITABLE RESOURCE ACTIONS
========================================================= */

export function useSupportResourceActions(resource) {
    if (
        !['faqs', 'categories', 'articles']
            .includes(resource)
    ) {
        throw new Error(
            'This support resource is not editable.',
        )
    }

    const mutation = useSupportMutation()
    const { execute } = mutation

    const create = useCallback(
        (form, options = {}) => execute(() => {
            const body = buildSupportPayload(
                resource,
                form,
                options,
            )

            return supportApi[resource].create(body)
        }),
        [
            resource,
            execute,
        ],
    )

    const update = useCallback(
        (record, form, options = {}) => execute(() => {
            if (!record?.id) {
                throw new Error(
                    'A support record is required.',
                )
            }

            const body = buildSupportUpdatePayload(
                resource,
                form,
                record,
                options,
            )

            return supportApi[resource].update(
                record.id,
                body,
            )
        }),
        [
            resource,
            execute,
        ],
    )

    const remove = useCallback(
        (id) => execute(
            () => supportApi[resource].remove(id),
        ),
        [
            resource,
            execute,
        ],
    )

    const changeStatus = useCallback(
        (id, status) => execute(() => {
            if (resource !== 'articles') {
                throw new Error(
                    'Dedicated status updates are only available for articles.',
                )
            }

            return supportApi.articles.status(
                id,
                validateArticleStatus(status),
            )
        }),
        [
            resource,
            execute,
        ],
    )

    const setPublished = useCallback(
        (id, isPublished) => execute(() => {
            if (resource !== 'faqs') {
                throw new Error(
                    'This action is only available for FAQs.',
                )
            }

            if (typeof isPublished !== 'boolean') {
                throw new Error(
                    'Invalid publication state.',
                )
            }

            return supportApi.faqs.update(
                id,
                { isPublished },
            )
        }),
        [
            resource,
            execute,
        ],
    )

    const setActive = useCallback(
        (id, isActive) => execute(() => {
            if (resource !== 'categories') {
                throw new Error(
                    'This action is only available for categories.',
                )
            }

            if (typeof isActive !== 'boolean') {
                throw new Error(
                    'Invalid category state.',
                )
            }

            return supportApi.categories.update(
                id,
                isActive
                    ? { isActive: true }
                    : {
                        isActive: false,
                        isFeatured: false,
                    },
            )
        }),
        [
            resource,
            execute,
        ],
    )

    return {
        ...mutation,
        create,
        update,
        remove,
        changeStatus,
        setPublished,
        setActive,
    }
}

/* =========================================================
   COMPLETE CATEGORY LOOKUP

   Retrieves all available category pages.
   Supports article forms without silently limiting
   the category selection to the first 100 records.
========================================================= */

export function useSupportCategoryOptions(
    enabled = true,
) {
    const loader = useCallback(async (signal) => {
        const items = []
        const seen = new Set()

        let page = 1
        let totalPages = 1

        do {
            if (signal.aborted) {
                const error = new Error(
                    'Category loading cancelled.',
                )

                error.name = 'AbortError'
                throw error
            }

            const response =
                await supportApi.categories.list(
                    {
                        page,
                        limit: 100,
                        sort: 'newest',
                    },
                    signal,
                )

            for (const item of response.items) {
                if (!seen.has(item.id)) {
                    seen.add(item.id)
                    items.push(item)
                }
            }

            totalPages =
                response.pagination.totalPages

            page += 1

            if (
                page > 100000 &&
                page <= totalPages
            ) {
                throw new Error(
                    'Category lookup exceeded supported pagination.',
                )
            }
        } while (page <= totalPages)

        return items.sort(
            (left, right) => String(left.title ?? '')
                .localeCompare(
                    String(right.title ?? ''),
                ),
        )
    }, [])

    const request = useSupportRequest(
        loader,
        enabled,
    )

    return {
        ...request,

        categories: request.data ?? [],

        options: (request.data ?? []).map(
            (category) => ({
                value: category.id,
                label: category.title,
                isActive: category.isActive,
            }),
        ),
    }
}