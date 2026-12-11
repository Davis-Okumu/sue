import {
    USE_MOCK_DATA,
} from '../config/env.js'

/* =========================================================
   SUE — Books, Wellness & Growth
   Customer Support Hooks
   File: src/hooks/useSupport.js
   ========================================================= */

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    getSupportConfiguration,
    getSupportCategories,
    getSupportCategory,
    getSupportArticles,
    getSupportArticle,
    searchSupportArticles,
    getFeaturedSupportArticles,
    getRelatedSupportArticles,
    getFAQData,
    getContactConfiguration,
    getContactCategories,
    getSupportChannels,
    getSupportCentreData,
    getSupportServiceStatus,
    getSupportErrorMessage,
    SUPPORT_SORT_OPTIONS,
} from '../services/support.service.js'

import {
    getContactSubmissionAvailability,
    validateContactSubmission,
    normalizeContactSubmissionError,
    submitContactMessage,
} from '../services/contact.service.js'

import {
    getCsrfServiceAvailability,
} from '../services/csrf.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const SERVICE_STATUS =
    getSupportServiceStatus()

const DEFAULT_PAGE_SIZE = 12

const MAX_PAGE_SIZE = 100

const MAX_SEARCH_LENGTH = 200

const DEFAULT_SEARCH_DELAY = 350

const EMPTY_ITEMS = Object.freeze([])

const EMPTY_PAGINATION = Object.freeze({
    page: 1,

    pageSize: DEFAULT_PAGE_SIZE,

    totalItems: null,

    totalPages: null,

    hasPreviousPage: false,

    hasNextPage: false,
})

/* =========================================================
   SUPPORT REQUEST STATUS
   ========================================================= */

export const SUPPORT_STATUS = Object.freeze({
    IDLE: 'idle',

    DISABLED: 'disabled',

    UNAVAILABLE: 'unavailable',

    LOADING: 'loading',

    REFRESHING: 'refreshing',

    READY: 'ready',

    EMPTY: 'empty',

    ERROR: 'error',
})

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeText(
    value,
    maximumLength = MAX_SEARCH_LENGTH
) {
    return typeof value === 'string'
        ? value.trim().slice(0, maximumLength)
        : ''
}

function normalizeIdentifier(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return ''
    }

    const identifier = String(value).trim()

    return /^[a-zA-Z0-9_-]{1,128}$/.test(
        identifier
    )
        ? identifier
        : ''
}

function normalizeInteger(
    value,
    fallback,
    minimum,
    maximum
) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return fallback
    }

    const number = Number(value)

    if (!Number.isInteger(number)) {
        return fallback
    }

    return Math.min(
        maximum,
        Math.max(minimum, number)
    )
}

function normalizeCategory(value) {
    if (
        !value ||
        value === 'all'
    ) {
        return ''
    }

    return normalizeIdentifier(value)
}

function normalizeSort(value) {
    return Object.values(
        SUPPORT_SORT_OPTIONS
    ).includes(value)
        ? value
        : SUPPORT_SORT_OPTIONS.DEFAULT
}

function normalizeSearchText(value) {
    return typeof value === 'string'
        ? value
            .normalize('NFD')
            .replace(/\p{M}/gu, '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim()
        : ''
}

function getSearchTerms(value) {
    return [
        ...new Set(
            normalizeSearchText(value)
                .split(' ')
                .filter(Boolean)
        ),
    ].slice(0, 20)
}

function isVisible(item) {
    if (!isObject(item)) {
        return false
    }

    return (
        item.enabled !== false &&
        item.visible !== false &&
        item.published !== false &&
        (
            !item.status ||
            ['active', 'published'].includes(
                item.status
            )
        )
    )
}

function uniqueById(items) {
    const seen = new Set()

    return items.filter((item) => {
        if (
            !item?.id ||
            seen.has(item.id)
        ) {
            return false
        }

        seen.add(item.id)

        return true
    })
}

/* =========================================================
   SERVICE CAPABILITIES
   ========================================================= */

export function getSupportCapabilities() {
    return {
        ...SERVICE_STATUS,

        canBrowseKnowledgeBase:
            SERVICE_STATUS.isAvailable === true &&
            SERVICE_STATUS.knowledgeBaseEnabled === true,

        canSearch:
            SERVICE_STATUS.isAvailable === true &&
            SERVICE_STATUS.supportsArticleSearch === true,

        canBrowseFAQ:
            SERVICE_STATUS.isAvailable === true &&
            SERVICE_STATUS.faqEnabled === true,

        canLoadContactConfiguration:
            SERVICE_STATUS.isAvailable === true &&
            SERVICE_STATUS.contactEnabled === true,

        canSubmitEnquiry:
            SERVICE_STATUS.isAvailable === true &&
            SERVICE_STATUS.contactEnabled === true &&
            getContactSubmissionAvailability().available === true,

        canCreateTicket: false,

        canReplyToTicket: false,

        canUploadAttachment: false,

        canStartLiveChat: false,
    }
}

const CAPABILITIES =
    getSupportCapabilities()

/* =========================================================
   SUPPORT HOOK ERROR
   ========================================================= */

export class SupportHookError extends Error {
    constructor(
        message,
        {
            code = 'SUPPORT_HOOK_ERROR',

            status = null,
        } = {}
    ) {
        super(message)

        this.name = 'SupportHookError'

        this.code = code

        this.status = status
    }
}

/* =========================================================
   ERROR MESSAGE RESOLUTION
   ========================================================= */

function resolveErrorMessage(error) {
    switch (error?.code) {
        case 'INVALID_SUPPORT_RESOURCE':
            return 'The requested support resource is invalid.'

        case 'INVALID_SUPPORT_DATA':
            return 'The website received invalid support information.'

        case 'INVALID_SUPPORT_PAGINATION':
            return 'The website received invalid pagination information.'

        default:
            return getSupportErrorMessage(error)
    }
}

/* =========================================================
   COLLECTION VALIDATION
   ========================================================= */

function validateCollection(value) {
    if (!Array.isArray(value)) {
        throw new SupportHookError(
            'Invalid support collection.',
            {
                code: 'INVALID_SUPPORT_DATA',
            }
        )
    }

    return uniqueById(
        value.filter(isVisible)
    )
}

function validateDocument(value) {
    if (!isObject(value)) {
        throw new SupportHookError(
            'Invalid support document.',
            {
                code: 'INVALID_SUPPORT_DATA',
            }
        )
    }

    if (
        (
            value.isMock === true ||
            value.isPreview === true
        ) &&
        !USE_MOCK_DATA
    ) {
        throw new SupportHookError(
            'Development support content is unavailable.',
            {
                code: 'SUPPORT_MOCK_NOT_ALLOWED',
            }
        )
    }

    return value
}

/* =========================================================
   PAGINATION NORMALIZATION
   ========================================================= */

function normalizePagination(
    pagination,
    {
        page = 1,

        pageSize = DEFAULT_PAGE_SIZE,
    } = {}
) {
    const source = isObject(pagination)
        ? pagination
        : {}

    const currentPage = normalizeInteger(
        source.page,
        page,
        1,
        10000
    )

    const currentPageSize = normalizeInteger(
        source.pageSize,
        pageSize,
        1,
        MAX_PAGE_SIZE
    )

    const totalItems =
        Number.isInteger(source.totalItems) &&
        source.totalItems >= 0
            ? source.totalItems
            : null

    const totalPages =
        totalItems !== null
            ? Math.ceil(
                totalItems /
                currentPageSize
            )
            : Number.isInteger(
                source.totalPages
            ) &&
            source.totalPages >= 0
                ? source.totalPages
                : null

    return {
        page: currentPage,

        pageSize: currentPageSize,

        totalItems,

        totalPages,

        hasPreviousPage:
            currentPage > 1,

        hasNextPage:
            totalPages !== null
                ? currentPage < totalPages
                : source.hasNextPage === true,
    }
}

/* =========================================================
   PAGINATED RESPONSE VALIDATION
   ========================================================= */

function normalizeArticleResult(
    result,
    filters
) {
    const source =
        validateDocument(result)

    const items =
        validateCollection(
            source.items
        )

    const pagination =
        normalizePagination(
            source.pagination,
            filters
        )

    if (
        pagination.page !== filters.page ||
        pagination.pageSize !== filters.pageSize
    ) {
        throw new SupportHookError(
            'Support pagination does not match the request.',
            {
                code: 'INVALID_SUPPORT_PAGINATION',
            }
        )
    }

    return {
        ...source,

        items,

        pagination,
    }
}

/* =========================================================
   EMPTY DATA CHECK
   ========================================================= */

function isEmptyData(data) {
    if (
        data === null ||
        data === undefined
    ) {
        return true
    }

    if (Array.isArray(data)) {
        return data.length === 0
    }

    if (Array.isArray(data.items)) {
        return data.items.length === 0
    }

    return false
}

/* =========================================================
   DEBOUNCED VALUE HOOK
   ========================================================= */

export function useDebouncedSupportValue(
    value,
    delay = DEFAULT_SEARCH_DELAY
) {
    const normalizedDelay =
        normalizeInteger(
            delay,
            DEFAULT_SEARCH_DELAY,
            0,
            3000
        )

    const [
        debouncedValue,
        setDebouncedValue,
    ] = useState(value)

    useEffect(() => {
        const timeout = setTimeout(
            () => {
                setDebouncedValue(value)
            },
            normalizedDelay
        )

        return () => {
            clearTimeout(timeout)
        }
    }, [
        value,
        normalizedDelay,
    ])

    return debouncedValue
}

/* =========================================================
   GENERIC SUPPORT RESOURCE HOOK

   Centralized request lifecycle used by the public hooks.
   ========================================================= */

function useSupportResource({
    resourceKey,

    loader,

    enabled = true,

    available = true,

    refreshOnReconnect = true,

    refreshOnFocus = false,

    keepPreviousData = true,
}) {
    const [
        requestVersion,
        setRequestVersion,
    ] = useState(0)

    const [
        requestState,
        setRequestState,
    ] = useState({
        key: null,

        data: null,

        error: null,

        completed: false,

        lastFetchedAt: null,
    })

    const canFetch =
        enabled &&
        available &&
        Boolean(resourceKey) &&
        typeof loader === 'function'

    const requestKey = JSON.stringify([
        resourceKey,

        requestVersion,
    ])

    /* =====================================================
       REFRESH
       ===================================================== */

    const refresh = useCallback(() => {
        if (!canFetch) {
            return false
        }

        setRequestVersion(
            (previous) =>
                previous + 1
        )

        return true
    }, [
        canFetch,
    ])

    /* =====================================================
       RESOURCE REQUEST
       ===================================================== */

    useEffect(() => {
        if (!canFetch) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function loadResource() {
            try {
                const result = await loader({
                    signal:
                        controller.signal,

                    refresh:
                        requestVersion > 0,
                })

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                setRequestState({
                    key: requestKey,

                    resourceKey,

                    data: result,

                    error: null,

                    completed: true,

                    lastFetchedAt:
                        new Date().toISOString(),
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setRequestState({
                    key: requestKey,

                    resourceKey,

                    data: null,

                    error,

                    completed: true,

                    lastFetchedAt: null,
                })
            }
        }

        loadResource()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        canFetch,
        loader,
        requestKey,
        resourceKey,
        requestVersion,
    ])

    /* =====================================================
       RECONNECT REFRESH
       ===================================================== */

    useEffect(() => {
        if (
            !canFetch ||
            !refreshOnReconnect
        ) {
            return undefined
        }

        window.addEventListener(
            'online',
            refresh
        )

        return () => {
            window.removeEventListener(
                'online',
                refresh
            )
        }
    }, [
        canFetch,
        refreshOnReconnect,
        refresh,
    ])

    /* =====================================================
       FOCUS REFRESH
       ===================================================== */

    useEffect(() => {
        if (
            !canFetch ||
            !refreshOnFocus
        ) {
            return undefined
        }

        window.addEventListener(
            'focus',
            refresh
        )

        return () => {
            window.removeEventListener(
                'focus',
                refresh
            )
        }
    }, [
        canFetch,
        refreshOnFocus,
        refresh,
    ])

    /* =====================================================
       DERIVED STATE
       ===================================================== */

    const matchesResource =
        requestState.resourceKey ===
            resourceKey

    const matchesRequest =
        requestState.key ===
            requestKey

    const data =
        !canFetch
            ? null
            : matchesRequest
                ? requestState.data
                : keepPreviousData &&
                    matchesResource
                    ? requestState.data
                    : null

    const error =
        canFetch &&
        matchesRequest
            ? requestState.error
            : null

    const isFetching =
        canFetch &&
        (
            !matchesRequest ||
            !requestState.completed
        )

    const isLoading =
        isFetching &&
        data === null

    const isRefreshing =
        isFetching &&
        data !== null

    const isEmpty =
        canFetch &&
        !isFetching &&
        !error &&
        isEmptyData(data)

    const isReady =
        canFetch &&
        !isFetching &&
        !error &&
        !isEmptyData(data)

    let status =
        SUPPORT_STATUS.IDLE

    if (!enabled) {
        status =
            SUPPORT_STATUS.DISABLED
    } else if (!available) {
        status =
            SUPPORT_STATUS.UNAVAILABLE
    } else if (isLoading) {
        status =
            SUPPORT_STATUS.LOADING
    } else if (isRefreshing) {
        status =
            SUPPORT_STATUS.REFRESHING
    } else if (error) {
        status =
            SUPPORT_STATUS.ERROR
    } else if (isEmpty) {
        status =
            SUPPORT_STATUS.EMPTY
    } else if (isReady) {
        status =
            SUPPORT_STATUS.READY
    }

    return {
        data,

        status,

        enabled,

        available,

        canFetch,

        isLoading,

        isRefreshing,

        isFetching,

        isReady,

        isEmpty,

        isUnavailable:
            enabled &&
            !available,

        hasError:
            Boolean(error),

        error,

        errorMessage:
            error
                ? resolveErrorMessage(error)
                : '',

        isMock:
            data?.isMock === true ||
            (
                data !== null &&
                SERVICE_STATUS.isMock === true
            ),

        isPreview:
            data?.isPreview === true ||
            (
                data !== null &&
                SERVICE_STATUS.isMock === true
            ),

        lastFetchedAt:
            canFetch &&
            matchesResource
                ? requestState.lastFetchedAt
                : null,

        refresh,

        retry: refresh,

        reload: refresh,
    }
}

/* =========================================================
   SUPPORT CONFIGURATION HOOK
   ========================================================= */

export function useSupportConfiguration(
    {
        enabled = true,

        refreshOnReconnect = true,

        refreshOnFocus = false,
    } = {}
) {
    const loader = useCallback(
        async (options) => {
            const result =
                await getSupportConfiguration(
                    options
                )

            return validateDocument(result)
        },
        []
    )

    const resource = useSupportResource({
        resourceKey:
            'support-configuration',

        loader,

        enabled,

        available:
            CAPABILITIES.isAvailable,

        refreshOnReconnect,

        refreshOnFocus,
    })

    const configuration =
        resource.data

    return {
        ...resource,

        configuration,

        knowledgeBaseEnabled:
            configuration?.knowledgeBaseEnabled === true,

        faqEnabled:
            configuration?.faqEnabled === true,

        contactEnabled:
            configuration?.contactEnabled === true,

        searchEnabled:
            configuration?.searchEnabled === true,

        ticketSubmissionEnabled: false,

        liveChatEnabled: false,

        attachmentsEnabled: false,

        settings:
            configuration?.settings ??
            {},
    }
}

/* =========================================================
   SUPPORT CATEGORIES HOOK
   ========================================================= */

export function useSupportCategories(
    {
        enabled = true,

        refreshOnReconnect = true,
    } = {}
) {
    const loader = useCallback(
        async (options) => {
            const result =
                await getSupportCategories(
                    options
                )

            return validateCollection(
                result
            )
        },
        []
    )

    const resource = useSupportResource({
        resourceKey:
            'support-categories',

        loader,

        enabled,

        available:
            CAPABILITIES.canBrowseKnowledgeBase,

        refreshOnReconnect,
    })

    const categories =
        resource.data ??
        EMPTY_ITEMS

    const getCategory = useCallback(
        (categoryId) => {
            const id =
                normalizeIdentifier(
                    categoryId
                )

            return categories.find(
                (category) =>
                    category.id === id ||
                    category.slug === id
            ) ?? null
        },
        [categories]
    )

    return {
        ...resource,

        categories,

        totalCategories:
            categories.length,

        getCategory,

        hasCategories:
            categories.length > 0,
    }
}

/* =========================================================
   INDIVIDUAL SUPPORT CATEGORY HOOK
   ========================================================= */

export function useSupportCategory(
    categoryId,
    {
        enabled = true,
    } = {}
) {
    const id =
        normalizeIdentifier(
            categoryId
        )

    const loader = useCallback(
        async (options) => {
            const result =
                await getSupportCategory(
                    id,
                    options
                )

            return validateDocument(
                result
            )
        },
        [id]
    )

    const resource = useSupportResource({
        resourceKey:
            id
                ? `support-category:${id}`
                : '',

        loader,

        enabled:
            enabled &&
            Boolean(id),

        available:
            CAPABILITIES.canBrowseKnowledgeBase,

        keepPreviousData: false,
    })

    return {
        ...resource,

        categoryId: id,

        category:
            resource.data,

        hasValidCategoryId:
            Boolean(id),
    }
}

/* =========================================================
   SUPPORT ARTICLE FILTERS
   ========================================================= */

function createArticleFilters(
    initialFilters = {}
) {
    return {
        query: normalizeText(
            initialFilters.query ??
            initialFilters.search
        ),

        categoryId:
            normalizeCategory(
                initialFilters.categoryId ??
                initialFilters.category
            ),

        sort: normalizeSort(
            initialFilters.sort
        ),

        featured:
            initialFilters.featured === true,

        popular:
            initialFilters.popular === true,

        page: normalizeInteger(
            initialFilters.page,
            1,
            1,
            10000
        ),

        pageSize: normalizeInteger(
            initialFilters.pageSize,
            DEFAULT_PAGE_SIZE,
            1,
            MAX_PAGE_SIZE
        ),
    }
}

/* =========================================================
   SUPPORT ARTICLES HOOK
   ========================================================= */

export function useSupportArticles(
    initialFilters = {},
    {
        enabled = true,

        searchDelay =
            DEFAULT_SEARCH_DELAY,

        refreshOnReconnect = true,

        searchOnly = false,
    } = {}
) {
    const [
        filters,
        setFiltersState,
    ] = useState(
        () =>
            createArticleFilters(
                initialFilters
            )
    )

    const debouncedQuery =
        useDebouncedSupportValue(
            filters.query,
            searchDelay
        )

    const isDebouncing =
        filters.query !==
        debouncedQuery

    const requestFilters = useMemo(
        () => ({
            ...filters,

            query:
                debouncedQuery,

            sort:
                debouncedQuery &&
                filters.sort ===
                    SUPPORT_SORT_OPTIONS.DEFAULT
                    ? SUPPORT_SORT_OPTIONS.RELEVANCE
                    : filters.sort,
        }),
        [
            filters,
            debouncedQuery,
        ]
    )

    const hasSearchQuery =
        Boolean(
            requestFilters.query
        )

    const loader = useCallback(
        async (options) => {
            const result =
                requestFilters.query
                    ? await searchSupportArticles(
                        requestFilters.query,

                        requestFilters,

                        options
                    )
                    : await getSupportArticles(
                        requestFilters,

                        options
                    )

            return normalizeArticleResult(
                result,
                requestFilters
            )
        },
        [requestFilters]
    )

    const resourceKey =
        JSON.stringify([
            'support-articles',

            requestFilters,
        ])

    const resource = useSupportResource({
        resourceKey,

        loader,

        enabled:
            enabled &&
            !isDebouncing &&
            (
                !searchOnly ||
                hasSearchQuery
            ),

        available:
            CAPABILITIES.canBrowseKnowledgeBase &&
            (
                !hasSearchQuery ||
                CAPABILITIES.canSearch
            ),

        refreshOnReconnect,

        keepPreviousData: false,
    })

    const articles =
        resource.data?.items ??
        EMPTY_ITEMS

    const pagination =
        resource.data?.pagination ??
        {
            ...EMPTY_PAGINATION,

            page:
                filters.page,

            pageSize:
                filters.pageSize,
        }

    /* =====================================================
       FILTER UPDATES
       ===================================================== */

    const setFilters = useCallback(
        (updates = {}) => {
            if (!isObject(updates)) {
                return
            }

            setFiltersState((previous) => {
                const next =
                    createArticleFilters({
                        ...previous,

                        ...updates,
                    })

                const changed =
                    next.query !== previous.query ||
                    next.categoryId !== previous.categoryId ||
                    next.sort !== previous.sort ||
                    next.featured !== previous.featured ||
                    next.popular !== previous.popular ||
                    next.pageSize !== previous.pageSize

                if (changed) {
                    next.page = 1
                }

                return JSON.stringify(next) ===
                    JSON.stringify(previous)
                    ? previous
                    : next
            })
        },
        []
    )

    const setSearch = useCallback(
        (query) => {
            setFilters({
                query:
                    normalizeText(query),
            })
        },
        [setFilters]
    )

    const setCategory = useCallback(
        (categoryId) => {
            setFilters({
                categoryId:
                    normalizeCategory(
                        categoryId
                    ),
            })
        },
        [setFilters]
    )

    const setSort = useCallback(
        (sort) => {
            setFilters({
                sort:
                    normalizeSort(sort),
            })
        },
        [setFilters]
    )

    const setFeatured = useCallback(
        (featured) => {
            setFilters({
                featured:
                    featured === true,
            })
        },
        [setFilters]
    )

    const setPopular = useCallback(
        (popular) => {
            setFilters({
                popular:
                    popular === true,
            })
        },
        [setFilters]
    )

    const setPageSize = useCallback(
        (pageSize) => {
            setFilters({
                pageSize:
                    normalizeInteger(
                        pageSize,
                        DEFAULT_PAGE_SIZE,
                        1,
                        MAX_PAGE_SIZE
                    ),
            })
        },
        [setFilters]
    )

    /* =====================================================
       PAGINATION ACTIONS
       ===================================================== */

    const setPage = useCallback(
        (page) => {
            const nextPage =
                normalizeInteger(
                    page,
                    1,
                    1,
                    10000
                )

            if (
                pagination.totalPages !== null &&
                nextPage >
                    Math.max(
                        1,
                        pagination.totalPages
                    )
            ) {
                return false
            }

            setFilters({
                page: nextPage,
            })

            return true
        },
        [
            pagination.totalPages,
            setFilters,
        ]
    )

    const nextPage = useCallback(
        () => {
            if (
                resource.isFetching ||
                !pagination.hasNextPage
            ) {
                return false
            }

            return setPage(
                pagination.page + 1
            )
        },
        [
            resource.isFetching,
            pagination.hasNextPage,
            pagination.page,
            setPage,
        ]
    )

    const previousPage = useCallback(
        () => {
            if (
                resource.isFetching ||
                !pagination.hasPreviousPage
            ) {
                return false
            }

            return setPage(
                pagination.page - 1
            )
        },
        [
            resource.isFetching,
            pagination.hasPreviousPage,
            pagination.page,
            setPage,
        ]
    )

    /* =====================================================
       RESET ACTIONS
       ===================================================== */

    const clearSearch = useCallback(
        () => {
            setFilters({
                query: '',
            })
        },
        [setFilters]
    )

    const clearFilters = useCallback(
        () => {
            setFiltersState(
                createArticleFilters()
            )
        },
        []
    )

    const hasActiveFilters =
        Boolean(filters.query) ||
        Boolean(filters.categoryId) ||
        filters.featured ||
        filters.popular ||
        filters.sort !==
            SUPPORT_SORT_OPTIONS.DEFAULT

    return {
        ...resource,

        status:
            isDebouncing && enabled
                ? SUPPORT_STATUS.LOADING
                : resource.status,

        isLoading:
            resource.isLoading ||
            (
                enabled &&
                isDebouncing
            ),

        isSearching:
            enabled &&
            Boolean(filters.query) &&
            (
                isDebouncing ||
                resource.isFetching
            ),

        isDebouncing,

        articles,

        items: articles,

        filters,

        requestFilters,

        query:
            filters.query,

        search:
            filters.query,

        debouncedQuery,

        categoryId:
            filters.categoryId,

        sort:
            filters.sort,

        pagination,

        page:
            pagination.page,

        pageSize:
            pagination.pageSize,

        totalItems:
            pagination.totalItems,

        totalPages:
            pagination.totalPages,

        hasNextPage:
            pagination.hasNextPage,

        hasPreviousPage:
            pagination.hasPreviousPage,

        hasActiveFilters,

        hasArticles:
            articles.length > 0,

        hasSearchQuery:
            Boolean(filters.query),

        hasNoResults:
            resource.isEmpty &&
            !isDebouncing,

        setFilters,

        setSearch,

        setQuery: setSearch,

        setCategory,

        setSort,

        setFeatured,

        setPopular,

        setPage,

        setPageSize,

        nextPage,

        previousPage,

        clearSearch,

        clearFilters,

        resetFilters: clearFilters,
    }
}

/* =========================================================
   SUPPORT SEARCH HOOK
   ========================================================= */

export function useSupportSearch(
    {
        initialQuery = '',

        initialCategory = '',

        pageSize = DEFAULT_PAGE_SIZE,

        searchDelay = DEFAULT_SEARCH_DELAY,

        enabled = true,
    } = {}
) {
    return useSupportArticles(
        {
            query:
                initialQuery,

            categoryId:
                initialCategory,

            pageSize,

            sort:
                SUPPORT_SORT_OPTIONS.RELEVANCE,
        },
        {
            enabled,

            searchDelay,

            searchOnly: true,
        }
    )
}

/* =========================================================
   INDIVIDUAL SUPPORT ARTICLE HOOK
   ========================================================= */

export function useSupportArticle(
    articleId,
    {
        enabled = true,

        refreshOnReconnect = true,
    } = {}
) {
    const id =
        normalizeIdentifier(
            articleId
        )

    const loader = useCallback(
        async (options) => {
            const result =
                await getSupportArticle(
                    id,
                    options
                )

            return validateDocument(
                result
            )
        },
        [id]
    )

    const resource = useSupportResource({
        resourceKey:
            id
                ? `support-article:${id}`
                : '',

        loader,

        enabled:
            enabled &&
            Boolean(id),

        available:
            CAPABILITIES.canBrowseKnowledgeBase,

        refreshOnReconnect,

        keepPreviousData: false,
    })

    const article =
        resource.data

    return {
        ...resource,

        articleId: id,

        article,

        title:
            article?.title ??
            '',

        answer:
            article?.answer ??
            '',

        paragraphs:
            article?.paragraphs ??
            EMPTY_ITEMS,

        categoryId:
            article?.categoryId ??
            '',

        hasArticle:
            Boolean(article),

        hasValidArticleId:
            Boolean(id),
    }
}

/* =========================================================
   FEATURED SUPPORT ARTICLES HOOK
   ========================================================= */

export function useFeaturedSupportArticles(
    {
        enabled = true,

        limit = 6,
    } = {}
) {
    const normalizedLimit =
        normalizeInteger(
            limit,
            6,
            1,
            30
        )

    const loader = useCallback(
        async (options) => {
            const result =
                await getFeaturedSupportArticles(
                    normalizedLimit,
                    options
                )

            return validateCollection(
                result
            )
        },
        [normalizedLimit]
    )

    const resource = useSupportResource({
        resourceKey:
            `support-featured:${normalizedLimit}`,

        loader,

        enabled,

        available:
            CAPABILITIES.canBrowseKnowledgeBase,
    })

    const articles =
        resource.data ??
        EMPTY_ITEMS

    return {
        ...resource,

        articles,

        items: articles,

        hasArticles:
            articles.length > 0,
    }
}

/* =========================================================
   RELATED SUPPORT ARTICLES HOOK
   ========================================================= */

export function useRelatedSupportArticles(
    articleId,
    {
        enabled = true,

        limit = 4,
    } = {}
) {
    const id =
        normalizeIdentifier(
            articleId
        )

    const normalizedLimit =
        normalizeInteger(
            limit,
            4,
            1,
            20
        )

    const loader = useCallback(
        async (options) => {
            const result =
                await getRelatedSupportArticles(
                    id,

                    normalizedLimit,

                    options
                )

            return validateCollection(
                result
            )
        },
        [
            id,
            normalizedLimit,
        ]
    )

    const resource = useSupportResource({
        resourceKey:
            id
                ? `support-related:${id}:${normalizedLimit}`
                : '',

        loader,

        enabled:
            enabled &&
            Boolean(id),

        available:
            CAPABILITIES.canBrowseKnowledgeBase,

        keepPreviousData: false,
    })

    const articles =
        resource.data ??
        EMPTY_ITEMS

    return {
        ...resource,

        articleId: id,

        articles,

        items: articles,

        hasArticles:
            articles.length > 0,
    }
}

/* =========================================================
   FAQ QUESTION MATCHING
   ========================================================= */

function matchesFAQQuestion(
    question,
    terms,
    categoryName = ''
) {
    if (!terms.length) {
        return true
    }

    const keywords =
        Array.isArray(question.keywords)
            ? question.keywords.join(' ')
            : ''

    const searchableContent =
        normalizeSearchText(
            [
                question.question,

                question.title,

                question.answer,

                question.categoryTitle,

                categoryName,

                keywords,
            ]
                .filter(Boolean)
                .join(' ')
        )

    return terms.every(
        (term) =>
            searchableContent.includes(term)
    )
}

/* =========================================================
   FAQ HOOK
   ========================================================= */

export function useFAQ(
    {
        enabled = true,

        initialCategory = '',

        initialSearch = '',

        allowMultipleOpen = false,

        searchDelay = 150,

        refreshOnReconnect = true,
    } = {}
) {
    const [
        search,
        setSearchState,
    ] = useState(
        () =>
            normalizeText(
                initialSearch
            )
    )

    const [
        selectedCategory,
        setSelectedCategory,
    ] = useState(
        () =>
            normalizeCategory(
                initialCategory
            )
    )

    const [
        expandedQuestions,
        setExpandedQuestions,
    ] = useState([])

    const debouncedSearch =
        useDebouncedSupportValue(
            search,
            searchDelay
        )

    const loader = useCallback(
        async (options) => {
            const result =
                await getFAQData(options)

            const data =
                validateDocument(result)

            return {
                ...data,

                categories:
                    validateCollection(
                        data.categories
                    ),

                questions:
                    validateCollection(
                        data.questions
                    ),
            }
        },
        []
    )

    const resource = useSupportResource({
        resourceKey:
            'support-faq',

        loader,

        enabled,

        available:
            CAPABILITIES.canBrowseFAQ,

        refreshOnReconnect,
    })

    const categories =
        resource.data?.categories ??
        EMPTY_ITEMS

    const questions =
        resource.data?.questions ??
        EMPTY_ITEMS

    const categoryMap = useMemo(
        () =>
            new Map(
                categories.map(
                    (category) => [
                        category.id,
                        category,
                    ]
                )
            ),
        [categories]
    )

    const validQuestions = useMemo(
        () =>
            questions.filter(
                (question) =>
                    categoryMap.has(
                        question.categoryId
                    )
            ),
        [
            questions,
            categoryMap,
        ]
    )

    const searchTerms = useMemo(
        () =>
            getSearchTerms(
                debouncedSearch
            ),
        [debouncedSearch]
    )

    const searchedQuestions = useMemo(
        () =>
            validQuestions.filter(
                (question) =>
                    matchesFAQQuestion(
                        question,

                        searchTerms,

                        categoryMap.get(
                            question.categoryId
                        )?.title ??
                        ''
                    )
            ),
        [
            validQuestions,
            searchTerms,
            categoryMap,
        ]
    )

    const activeCategory =
        categoryMap.has(
            selectedCategory
        )
            ? selectedCategory
            : ''

    const filteredQuestions = useMemo(
        () =>
            activeCategory
                ? searchedQuestions.filter(
                    (question) =>
                        question.categoryId ===
                        activeCategory
                )
                : searchedQuestions,
        [
            searchedQuestions,
            activeCategory,
        ]
    )

    /* =====================================================
       CATEGORY COUNTS
       ===================================================== */

    const categoriesWithCounts = useMemo(
        () => {
            const counts = new Map()

            searchedQuestions.forEach(
                (question) => {
                    const count =
                        counts.get(
                            question.categoryId
                        ) ?? 0

                    counts.set(
                        question.categoryId,

                        count + 1
                    )
                }
            )

            return categories.map(
                (category) => ({
                    ...category,

                    questionCount:
                        counts.get(
                            category.id
                        ) ?? 0,
                })
            )
        },
        [
            categories,
            searchedQuestions,
        ]
    )

    /* =====================================================
       GROUPED QUESTIONS
       ===================================================== */

    const groupedQuestions = useMemo(
        () => {
            const groups = new Map()

            filteredQuestions.forEach(
                (question) => {
                    const categoryQuestions =
                        groups.get(
                            question.categoryId
                        ) ?? []

                    categoryQuestions.push(
                        question
                    )

                    groups.set(
                        question.categoryId,

                        categoryQuestions
                    )
                }
            )

            return categories
                .map((category) => ({
                    ...category,

                    questions:
                        groups.get(
                            category.id
                        ) ?? [],
                }))
                .filter(
                    (category) =>
                        category.questions.length > 0
                )
        },
        [
            categories,
            filteredQuestions,
        ]
    )

    /* =====================================================
       ACCORDION STATE
       ===================================================== */

    const visibleQuestionIds = useMemo(
        () =>
            new Set(
                filteredQuestions.map(
                    (question) =>
                        question.id
                )
            ),
        [filteredQuestions]
    )

    const openQuestionIds = useMemo(
        () =>
            expandedQuestions.filter(
                (id) =>
                    visibleQuestionIds.has(id)
            ),
        [
            expandedQuestions,
            visibleQuestionIds,
        ]
    )

    const isQuestionOpen = useCallback(
        (questionId) =>
            openQuestionIds.includes(
                questionId
            ),
        [openQuestionIds]
    )

    const toggleQuestion = useCallback(
        (questionId) => {
            if (
                !visibleQuestionIds.has(
                    questionId
                )
            ) {
                return
            }

            setExpandedQuestions(
                (previous) => {
                    if (
                        previous.includes(
                            questionId
                        )
                    ) {
                        return previous.filter(
                            (id) =>
                                id !== questionId
                        )
                    }

                    return allowMultipleOpen
                        ? [
                            ...previous,

                            questionId,
                        ]
                        : [
                            questionId,
                        ]
                }
            )
        },
        [
            visibleQuestionIds,
            allowMultipleOpen,
        ]
    )

    const expandAll = useCallback(
        () => {
            if (!allowMultipleOpen) {
                return false
            }

            setExpandedQuestions(
                Array.from(
                    visibleQuestionIds
                )
            )

            return true
        },
        [
            allowMultipleOpen,
            visibleQuestionIds,
        ]
    )

    const collapseAll = useCallback(
        () => {
            setExpandedQuestions([])
        },
        []
    )

    /* =====================================================
       FILTER ACTIONS
       ===================================================== */

    const setSearch = useCallback(
        (value) => {
            setSearchState(
                normalizeText(value)
            )

            setExpandedQuestions([])
        },
        []
    )

    const setCategory = useCallback(
        (value) => {
            setSelectedCategory(
                normalizeCategory(value)
            )

            setExpandedQuestions([])
        },
        []
    )

    const clearFilters = useCallback(
        () => {
            setSearchState('')

            setSelectedCategory('')

            setExpandedQuestions([])
        },
        []
    )

    const clearSearch = useCallback(
        () => {
            setSearchState('')

            setExpandedQuestions([])
        },
        []
    )

    return {
        ...resource,

        content:
            resource.data,

        categories:
            categoriesWithCounts,

        questions:
            filteredQuestions,

        allQuestions:
            validQuestions,

        groupedQuestions,

        search,

        debouncedSearch,

        selectedCategory:
            activeCategory,

        totalQuestions:
            validQuestions.length,

        filteredCount:
            filteredQuestions.length,

        searchResultCount:
            searchedQuestions.length,

        isSearching:
            search !==
            debouncedSearch,

        hasQuestions:
            filteredQuestions.length > 0,

        hasNoResults:
            resource.isReady &&
            search === debouncedSearch &&
            filteredQuestions.length === 0,

        hasActiveFilters:
            Boolean(search) ||
            Boolean(activeCategory),

        expandedQuestions:
            openQuestionIds,

        expandedCount:
            openQuestionIds.length,

        allExpanded:
            filteredQuestions.length > 0 &&
            openQuestionIds.length ===
                filteredQuestions.length,

        allowMultipleOpen,

        setSearch,

        setQuery: setSearch,

        setCategory,

        clearSearch,

        clearFilters,

        toggleQuestion,

        isQuestionOpen,

        expandAll,

        collapseAll,
    }
}

/* =========================================================
   CONTACT CONFIGURATION HOOK
   ========================================================= */

export function useContactConfiguration(
    {
        enabled = true,

        refreshOnReconnect = true,
    } = {}
) {
    const loader = useCallback(
        async (options) => {
            const result =
                await getContactConfiguration(
                    options
                )

            return validateDocument(
                result
            )
        },
        []
    )

    const resource = useSupportResource({
        resourceKey:
            'support-contact-configuration',

        loader,

        enabled,

        available:
            CAPABILITIES.canLoadContactConfiguration,

        refreshOnReconnect,
    })

    const configuration =
        resource.data

    return {
        ...resource,

        configuration,

        fields:
            configuration?.fields ??
            {},

        categories:
            configuration?.categories ??
            EMPTY_ITEMS,

        settings:
            configuration?.settings ??
            {},

        formEnabled:
            configuration?.enabled === true,

        requirePrivacyConsent: true,

        privacyPath:
            configuration?.privacyPath ??
            '/privacy-policy',

        privacyPolicyVersion:
            configuration?.privacyPolicyVersion ??
            null,

        privacyPolicyAvailable:
            configuration?.privacyPolicyAvailable === true,

        privacyPolicy:
            configuration?.privacyPolicy ??
            null,

        submissionEnabled:
            getContactSubmissionAvailability().available === true &&
            configuration?.submissionEnabled === true &&
            configuration?.settings?.submissionEnabled === true &&
            configuration?.privacyPolicyAvailable === true &&
            typeof configuration?.privacyPolicyVersion === 'string' &&
            configuration.privacyPolicyVersion.length > 0 &&
            configuration?.isMock !== true &&
            configuration?.isPreview !== true &&
            configuration?.settings?.previewOnly !== true &&
            resource.isPreview !== true,

        attachmentsEnabled: false,

        previewOnly:
            resource.isPreview,
    }
}

/* =========================================================
   CONTACT CATEGORIES HOOK
   ========================================================= */

export function useContactCategories(
    {
        enabled = true,
    } = {}
) {
    const loader = useCallback(
        async (options) => {
            const result =
                await getContactCategories(
                    options
                )

            return validateCollection(
                result
            )
        },
        []
    )

    const resource = useSupportResource({
        resourceKey:
            'support-contact-categories',

        loader,

        enabled,

        available:
            CAPABILITIES.canLoadContactConfiguration,
    })

    const categories =
        resource.data ??
        EMPTY_ITEMS

    return {
        ...resource,

        categories,

        hasCategories:
            categories.length > 0,
    }
}

/* =========================================================
   SUPPORT CHANNELS HOOK
   ========================================================= */

export function useSupportChannels(
    {
        enabled = true,
    } = {}
) {
    const loader = useCallback(
        async (options) => {
            const result =
                await getSupportChannels(
                    options
                )

            return validateCollection(
                result
            )
        },
        []
    )

    const resource = useSupportResource({
        resourceKey:
            'support-channels',

        loader,

        enabled,

        available:
            CAPABILITIES.isAvailable,
    })

    const channels =
        resource.data ??
        EMPTY_ITEMS

    return {
        ...resource,

        channels,

        hasChannels:
            channels.length > 0,
    }
}

/* =========================================================
   SUPPORT CENTRE CONTENT NORMALIZATION
   ========================================================= */

function normalizeSupportCentre(
    result
) {
    const source =
        validateDocument(result)

    const categories =
        validateCollection(
            source.categories ?? []
        ).map((category) => ({
            ...category,

            articles:
                validateCollection(
                    category.articles ?? []
                ).filter(
                    (article) =>
                        article.categoryId ===
                        category.id
                ),
        }))

    const channels =
        validateCollection(
            source.contact?.channels ??
            []
        )

    const configuration =
        isObject(source.configuration)
            ? source.configuration
            : {}

    return {
        ...source,

        configuration,

        categories:
            configuration.knowledgeBaseEnabled === true
                ? categories
                : [],

        contact: {
            ...(isObject(source.contact)
                ? source.contact
                : {}),

            channels,
        },

        settings: {
            ...(isObject(source.settings)
                ? source.settings
                : {}),

            ticketSubmissionEnabled: false,

            liveChatEnabled: false,

            attachmentsEnabled: false,
        },
    }
}

/* =========================================================
   SUPPORT CENTRE HOOK
   ========================================================= */

export function useSupportCentre(
    {
        enabled = true,

        initialSearch = '',

        initialCategory = '',

        searchDelay =
            DEFAULT_SEARCH_DELAY,

        refreshOnReconnect = true,
    } = {}
) {
    const [
        selectedCategory,
        setSelectedCategory,
    ] = useState(
        () =>
            normalizeCategory(
                initialCategory
            )
    )

    const loader = useCallback(
        async (options) => {
            const result =
                await getSupportCentreData(
                    options
                )

            return normalizeSupportCentre(
                result
            )
        },
        []
    )

    const resource = useSupportResource({
        resourceKey:
            'support-centre',

        loader,

        enabled,

        available:
            CAPABILITIES.isAvailable,

        refreshOnReconnect,
    })

    const content =
        resource.data

    const configuration =
        content?.configuration ??
        null

    const settings =
        content?.settings ??
        {}

    const categories =
        content?.categories ??
        EMPTY_ITEMS

    const channels =
        content?.contact?.channels ??
        EMPTY_ITEMS

    const knowledgeBaseEnabled =
        configuration?.knowledgeBaseEnabled === true

    const searchEnabled =
        knowledgeBaseEnabled &&
        configuration?.searchEnabled === true &&
        settings.showSearch !== false

    const activeCategory =
        categories.some(
            (category) =>
                category.id ===
                selectedCategory
        )
            ? selectedCategory
            : ''

    const searchState =
        useSupportSearch({
            initialQuery:
                initialSearch,

            initialCategory,

            searchDelay,

            enabled:
                enabled &&
                searchEnabled,
        })

    const articles = useMemo(
        () =>
            uniqueById(
                categories.flatMap(
                    (category) =>
                        category.articles
                )
            ),
        [categories]
    )

    const visibleCategories = useMemo(
        () =>
            activeCategory
                ? categories.filter(
                    (category) =>
                        category.id ===
                        activeCategory
                )
                : categories,
        [
            categories,
            activeCategory,
        ]
    )

    const featuredArticles = useMemo(
        () =>
            articles.filter(
                (article) =>
                    article.featured === true
            ),
        [articles]
    )

    const popularArticles = useMemo(
        () =>
            articles.filter(
                (article) =>
                    article.popular === true
            ),
        [articles]
    )

    const setSearchCategory =
        searchState.setCategory

    const clearSearchFilters =
        searchState.clearFilters

    const setCategory = useCallback(
        (categoryId) => {
            const id =
                normalizeCategory(
                    categoryId
                )

            setSelectedCategory(id)

            setSearchCategory(id)
        },
        [setSearchCategory]
    )

    const clearFilters = useCallback(
        () => {
            setSelectedCategory('')

            clearSearchFilters()
        },
        [clearSearchFilters]
    )

    const refreshCentre =
        resource.refresh

    const refreshSearch =
        searchState.refresh

    const hasSearchQuery =
        searchState.hasSearchQuery

    const refresh = useCallback(
        () => {
            const refreshed =
                refreshCentre()

            if (hasSearchQuery) {
                refreshSearch()
            }

            return refreshed
        },
        [
            refreshCentre,
            refreshSearch,
            hasSearchQuery,
        ]
    )

    const totalArticles =
        categories.reduce(
            (total, category) =>
                total +
                (
                    Number.isInteger(
                        category.articleCount
                    ) &&
                    category.articleCount >=
                        category.articles.length
                        ? category.articleCount
                        : category.articles.length
                ),
            0
        )

    return {
        ...resource,

        content,

        configuration,

        settings,

        hero:
            content?.hero ??
            null,

        categories,

        visibleCategories,

        articles,

        featuredArticles,

        popularArticles,

        channels,

        contact:
            content?.contact ??
            null,

        quickLinks:
            content?.quickLinks ??
            EMPTY_ITEMS,

        statistics: {
            totalCategories:
                categories.length,

            totalArticles,

            loadedArticles:
                articles.length,
        },

        selectedCategory:
            activeCategory,

        knowledgeBaseEnabled,

        searchEnabled,

        faqEnabled:
            configuration?.faqEnabled === true,

        contactEnabled:
            configuration?.contactEnabled === true,

        showCategories:
            knowledgeBaseEnabled &&
            settings.showCategories !== false,

        showSearch:
            searchEnabled,

        search:
            searchState.query,

        searchResults:
            searchEnabled
                ? searchState.articles
                : EMPTY_ITEMS,

        searchPagination:
            searchState.pagination,

        isSearching:
            searchState.isSearching,

        searchError:
            searchState.error,

        searchErrorMessage:
            searchState.errorMessage,

        hasSearchQuery,

        hasNoSearchResults:
            searchState.hasNoResults,

        isSearchMode:
            searchEnabled &&
            hasSearchQuery,

        setSearch:
            searchState.setSearch,

        clearSearch:
            searchState.clearSearch,

        setSearchPage:
            searchState.setPage,

        nextSearchPage:
            searchState.nextPage,

        previousSearchPage:
            searchState.previousPage,

        retrySearch:
            searchState.retry,

        setCategory,

        clearFilters,

        refresh,

        retry: refresh,

        reload: refresh,

        ticketSubmissionEnabled: false,

        attachmentsEnabled: false,

        liveChatEnabled: false,
    }
}

/* =========================================================
   SUPPORT AVAILABILITY HOOK
   ========================================================= */

export function useSupportStatus() {
    return CAPABILITIES
}

/* =========================================================
   MAIN SUPPORT HOOK
   ========================================================= */

export function useSupport(
    options = {}
) {
    return useSupportCentre(
        options
    )
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */


/* =========================================================
   CONTACT SUBMISSION STATE
   ========================================================= */

export const CONTACT_SUBMISSION_STATUS = Object.freeze({
    IDLE: 'idle',

    VALIDATING: 'validating',

    SUBMITTING: 'submitting',

    SUCCESS: 'success',

    ERROR: 'error',

    CANCELLED: 'cancelled',
})

const CONTACT_FORM_FIELDS = Object.freeze([
    'firstName',
    'lastName',
    'email',
    'phone',
    'category',
    'subject',
    'message',
    'acceptedPrivacy',
    'privacyPolicyVersion',
    'website',
])

function createContactSubmissionState() {
    return {
        status: CONTACT_SUBMISSION_STATUS.IDLE,

        fieldErrors: {},

        error: null,

        result: null,
    }
}

function sanitizeContactFieldErrors(errors) {
    if (
        !errors ||
        typeof errors !== 'object' ||
        Array.isArray(errors)
    ) {
        return {}
    }

    const normalized = {}

    for (const field of CONTACT_FORM_FIELDS) {
        const value = errors[field]

        if (
            typeof value === 'string' &&
            value.trim()
        ) {
            normalized[field] =
                value.trim().slice(0, 300)
        } else if (Array.isArray(value)) {
            const message = value.find(
                (item) =>
                    typeof item === 'string' &&
                    item.trim()
            )

            if (message) {
                normalized[field] =
                    message.trim().slice(0, 300)
            }
        }
    }

    return normalized
}

function createContactHookError(
    code,
    message,
    status = null
) {
    return {
        code,

        message,

        status,
    }
}

function resolveContactHookError(error) {
    let normalized

    try {
        normalized =
            normalizeContactSubmissionError(error)
    } catch {
        normalized = error
    }

    const code =
        typeof normalized?.code === 'string'
            ? normalized.code.slice(0, 100)
            : 'CONTACT_SUBMISSION_FAILED'

    const status =
        Number.isInteger(normalized?.status)
            ? normalized.status
            : null

    const messages = {
        CONTACT_SUBMISSION_DISABLED:
            'Contact submission is currently unavailable.',

        CONTACT_SERVICE_DISABLED:
            'Contact services are currently unavailable.',

        CONTACT_PREVIEW_ONLY:
            'This form is available for preview only.',

        CONTACT_VALIDATION_FAILED:
            'Please review the highlighted form fields.',

        CONTACT_PRIVACY_REQUIRED:
            'Please accept the privacy policy.',

        CONTACT_PRIVACY_POLICY_UNAVAILABLE:
            'The privacy policy is currently unavailable.',

        CONTACT_PRIVACY_POLICY_CHANGED:
            'The privacy policy has changed. Please review it again.',
    }

    let message =
        messages[code] ??
        'Your enquiry could not be submitted. Please try again later.'

    if (status === 429) {
        message =
            'Too many requests. Please wait before trying again.'
    } else if (status === 401 || status === 403) {
        message =
            'Your request could not be authorized. Please refresh the page.'
    }

    return createContactHookError(
        code,
        message,
        status
    )
}

function isContactConfigurationReady(configuration) {
    return (
        configuration !== null &&
        typeof configuration === 'object' &&
        configuration.submissionEnabled === true &&
        configuration.settings?.submissionEnabled === true &&
        configuration.settings?.previewOnly !== true &&
        configuration.isMock !== true &&
        configuration.isPreview !== true &&
        configuration.privacyPolicyAvailable === true &&
        typeof configuration.privacyPolicyVersion === 'string' &&
        configuration.privacyPolicyVersion.length > 0 &&
        configuration.privacyPolicyVersion.length <= 50 &&
        Array.isArray(configuration.categories) &&
        configuration.categories.length > 0
    )
}


/* =========================================================
   CONTACT SUBMISSION HOOK

   No automatic submission.
   No automatic retry.
   No local storage.
   No form payload logging.
   ========================================================= */

export function useContactSubmission(
    {
        configuration = null,

        enabled = true,
    } = {}
) {
    const [state, setState] = useState(
        createContactSubmissionState
    )

    const mountedRef = useRef(false)

    const activeRequestRef = useRef(null)

    const requestSequenceRef = useRef(0)

    const availability =
        getContactSubmissionAvailability()

    const csrfAvailability =
        getCsrfServiceAvailability()

    const canSubmit =
        enabled === true &&
        availability.available === true &&
        csrfAvailability.available === true &&
        isContactConfigurationReady(configuration)

    const privacyPolicyVersion =
        configuration?.privacyPolicyVersion ??
        null

    const isPreview =
        configuration?.isMock === true ||
        configuration?.isPreview === true ||
        configuration?.settings?.previewOnly === true ||
        USE_MOCK_DATA === true

    /* -----------------------------------------------------
       COMPONENT LIFECYCLE
       ----------------------------------------------------- */

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false

            requestSequenceRef.current += 1

            const activeRequest =
                activeRequestRef.current

            activeRequestRef.current = null

            activeRequest?.controller.abort()
        }
    }, [])

    /* -----------------------------------------------------
       CANCEL ACTIVE REQUEST
       ----------------------------------------------------- */

    const cancel = useCallback(() => {
        const activeRequest =
            activeRequestRef.current

        if (!activeRequest) {
            return false
        }

        requestSequenceRef.current += 1

        activeRequestRef.current = null

        activeRequest.controller.abort()

        if (mountedRef.current) {
            setState({
                ...createContactSubmissionState(),

                status:
                    CONTACT_SUBMISSION_STATUS.CANCELLED,
            })
        }

        return true
    }, [])

    /* -----------------------------------------------------
       CANCEL WHEN CONFIGURATION BECOMES INVALID
       ----------------------------------------------------- */

    useEffect(() => {
        const activeRequest =
            activeRequestRef.current

        if (
            activeRequest &&
            (
                !canSubmit ||
                activeRequest.privacyPolicyVersion !==
                    privacyPolicyVersion
            )
        ) {
            cancel()
        }
    }, [
        canSubmit,
        privacyPolicyVersion,
        cancel,
    ])

    /* -----------------------------------------------------
       FORM VALIDATION
       ----------------------------------------------------- */

    const validate = useCallback(
        (input) => {
            try {
                const validation =
                    validateContactSubmission(
                        input,
                        configuration
                    )

                const fieldErrors =
                    sanitizeContactFieldErrors(
                        validation.errors
                    )

                const valid =
                    validation.valid === true &&
                    Object.keys(fieldErrors).length === 0

                if (
                    mountedRef.current &&
                    !activeRequestRef.current
                ) {
                    setState((previous) => ({
                        ...previous,

                        fieldErrors,

                        error: null,

                        result: null,

                        status: valid
                            ? CONTACT_SUBMISSION_STATUS.IDLE
                            : CONTACT_SUBMISSION_STATUS.ERROR,
                    }))
                }

                return {
                    valid,

                    errors: fieldErrors,
                }
            } catch (error) {
                const normalizedError =
                    resolveContactHookError(error)

                if (
                    mountedRef.current &&
                    !activeRequestRef.current
                ) {
                    setState({
                        ...createContactSubmissionState(),

                        status:
                            CONTACT_SUBMISSION_STATUS.ERROR,

                        error: normalizedError,
                    })
                }

                return {
                    valid: false,

                    errors: {},

                    error: normalizedError,
                }
            }
        },
        [configuration]
    )

    /* -----------------------------------------------------
       CLEAR ERRORS
       ----------------------------------------------------- */

    const clearError = useCallback(
        (field = null) => {
            if (
                !mountedRef.current ||
                activeRequestRef.current
            ) {
                return
            }

            setState((previous) => {
                if (
                    typeof field === 'string' &&
                    CONTACT_FORM_FIELDS.includes(field)
                ) {
                    const fieldErrors = {
                        ...previous.fieldErrors,
                    }

                    delete fieldErrors[field]

                    return {
                        ...previous,

                        fieldErrors,

                        status:
                            Object.keys(fieldErrors).length === 0 &&
                            !previous.error &&
                            previous.status ===
                                CONTACT_SUBMISSION_STATUS.ERROR
                                ? CONTACT_SUBMISSION_STATUS.IDLE
                                : previous.status,
                    }
                }

                return {
                    ...previous,

                    fieldErrors: {},

                    error: null,

                    status:
                        previous.status ===
                            CONTACT_SUBMISSION_STATUS.ERROR
                            ? CONTACT_SUBMISSION_STATUS.IDLE
                            : previous.status,
                }
            })
        },
        []
    )

    /* -----------------------------------------------------
       RESET SUBMISSION STATE
       ----------------------------------------------------- */

    const reset = useCallback(() => {
        requestSequenceRef.current += 1

        const activeRequest =
            activeRequestRef.current

        activeRequestRef.current = null

        activeRequest?.controller.abort()

        if (mountedRef.current) {
            setState(
                createContactSubmissionState()
            )
        }
    }, [])

    /* -----------------------------------------------------
       SUBMIT CONTACT MESSAGE
       ----------------------------------------------------- */

    const submit = useCallback(
        async (input, options = {}) => {
            if (!mountedRef.current) {
                return {
                    accepted: false,

                    cancelled: true,
                }
            }

            /*
             * Synchronous request lock.
             *
             * React state alone cannot prevent two
             * submissions during the same render cycle.
             */

            if (activeRequestRef.current) {
                return {
                    accepted: false,

                    duplicate: true,
                }
            }

            /*
             * Never submit while the frontend or backend
             * configuration disables contact submission.
             */

            if (!canSubmit || isPreview) {
                const error =
                    createContactHookError(
                        'CONTACT_SUBMISSION_DISABLED',
                        'Contact submission is currently unavailable.'
                    )

                setState({
                    ...createContactSubmissionState(),

                    status:
                        CONTACT_SUBMISSION_STATUS.ERROR,

                    error,
                })

                return {
                    accepted: false,

                    error,
                }
            }

            const controller =
                new AbortController()

            const requestId =
                ++requestSequenceRef.current

            activeRequestRef.current = {
                requestId,

                controller,

                privacyPolicyVersion,
            }

            const isCurrentRequest = () => (
                mountedRef.current &&
                requestSequenceRef.current === requestId &&
                activeRequestRef.current?.requestId === requestId
            )

            setState({
                ...createContactSubmissionState(),

                status:
                    CONTACT_SUBMISSION_STATUS.VALIDATING,
            })

            try {
                const validation =
                    validateContactSubmission(
                        input,
                        configuration
                    )

                const fieldErrors =
                    sanitizeContactFieldErrors(
                        validation.errors
                    )

                if (
                    validation.valid !== true ||
                    Object.keys(fieldErrors).length > 0
                ) {
                    const error =
                        createContactHookError(
                            'CONTACT_VALIDATION_FAILED',
                            'Please review the highlighted form fields.',
                            400
                        )

                    if (isCurrentRequest()) {
                        setState({
                            ...createContactSubmissionState(),

                            status:
                                CONTACT_SUBMISSION_STATUS.ERROR,

                            fieldErrors,

                            error,
                        })
                    }

                    return {
                        accepted: false,

                        validationFailed: true,

                        fieldErrors,

                        error,
                    }
                }

                if (
                    controller.signal.aborted ||
                    !isCurrentRequest()
                ) {
                    return {
                        accepted: false,

                        cancelled: true,
                    }
                }

                setState({
                    ...createContactSubmissionState(),

                    status:
                        CONTACT_SUBMISSION_STATUS.SUBMITTING,
                })

                /*
                 * The contact service acquires validated
                 * CSRF headers internally.
                 *
                 * The same AbortSignal covers token
                 * acquisition and message submission.
                 */

                const response =
                    await submitContactMessage(
                        input,
                        {
                            configuration,

                            signal: controller.signal,
                        }
                    )

                if (
                    controller.signal.aborted ||
                    !isCurrentRequest()
                ) {
                    return {
                        accepted: false,

                        cancelled: true,
                    }
                }

                /*
                 * Never treat mock or preview results
                 * as successful real submissions.
                 */

                if (
                    response?.accepted !== true ||
                    response?.isMock !== false ||
                    response?.isPreview !== false
                ) {
                    throw createContactHookError(
                        'INVALID_CONTACT_RESPONSE',
                        'Invalid contact submission acknowledgement.'
                    )
                }

                const result = {
                    accepted: true,

                    message:
                        'Your enquiry has been received.',

                    isMock: false,

                    isPreview: false,
                }

                setState({
                    ...createContactSubmissionState(),

                    status:
                        CONTACT_SUBMISSION_STATUS.SUCCESS,

                    result,
                })

                return result
            } catch (error) {
                if (
                    controller.signal.aborted ||
                    isRequestCancelled(error) ||
                    !isCurrentRequest()
                ) {
                    if (isCurrentRequest()) {
                        setState({
                            ...createContactSubmissionState(),

                            status:
                                CONTACT_SUBMISSION_STATUS.CANCELLED,
                        })
                    }

                    return {
                        accepted: false,

                        cancelled: true,
                    }
                }

                const normalizedError =
                    resolveContactHookError(error)

                const fieldErrors =
                    sanitizeContactFieldErrors(
                        error?.details?.fieldErrors ??
                        error?.details?.errors ??
                        error?.fieldErrors
                    )

                setState({
                    ...createContactSubmissionState(),

                    status:
                        CONTACT_SUBMISSION_STATUS.ERROR,

                    fieldErrors,

                    error: normalizedError,
                })

                return {
                    accepted: false,

                    fieldErrors,

                    error: normalizedError,
                }
            } finally {
                /*
                 * An older request must never release
                 * the lock belonging to a newer request.
                 */

                if (
                    activeRequestRef.current?.requestId ===
                    requestId
                ) {
                    activeRequestRef.current = null
                }
            }
        },
        [
            canSubmit,
            configuration,
            isPreview,
            privacyPolicyVersion,
        ]
    )

    /* -----------------------------------------------------
       PUBLIC HOOK INTERFACE
       ----------------------------------------------------- */

    return {
        status: state.status,

        error: state.error,

        fieldErrors: state.fieldErrors,

        result: state.result,

        canSubmit,

        submissionEnabled: canSubmit,

        isPreview,

        privacyPolicyVersion,

        privacyPolicyAvailable:
            configuration?.privacyPolicyAvailable === true,

        isIdle:
            state.status ===
            CONTACT_SUBMISSION_STATUS.IDLE,

        isValidating:
            state.status ===
            CONTACT_SUBMISSION_STATUS.VALIDATING,

        isSubmitting:
            state.status ===
                CONTACT_SUBMISSION_STATUS.VALIDATING ||
            state.status ===
                CONTACT_SUBMISSION_STATUS.SUBMITTING,

        isSuccess:
            state.status ===
            CONTACT_SUBMISSION_STATUS.SUCCESS,

        isError:
            state.status ===
            CONTACT_SUBMISSION_STATUS.ERROR,

        isCancelled:
            state.status ===
            CONTACT_SUBMISSION_STATUS.CANCELLED,

        validate,

        submit,

        cancel,

        reset,

        clearError,
    }
}

export default useSupport