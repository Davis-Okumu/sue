
/* =========================================================
   SUE — Books, Wellness & Growth
   Homepage Data Management Hook
   File: src/hooks/useHomePage.js
   ========================================================= */

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import {
    getHomePage,
    findHomeSection,
    hasHomeCollectionErrors,
    HOME_SECTION_KEYS,
} from '../services/home.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

/* =========================================================
   INITIAL STATE
   ========================================================= */

const INITIAL_STATE = {
    data: null,

    status: 'idle',

    error: null,

    lastFetchedAt: null,
}

const EMPTY_SECTIONS = Object.freeze([])

const EMPTY_ITEMS = Object.freeze([])

/* =========================================================
   REQUEST STATUS
   ========================================================= */

export const HOME_PAGE_STATUS = Object.freeze({
    IDLE: 'idle',

    LOADING: 'loading',

    SUCCESS: 'success',

    ERROR: 'error',

    REFRESHING: 'refreshing',
})

/* =========================================================
   ERROR NORMALIZATION
   ========================================================= */

function normalizeError(error) {
    return {
        message:
            error?.message ||
            'Unable to load the homepage. Please try again.',

        code:
            error?.code ||
            'HOME_PAGE_ERROR',

        status:
            error?.status ??
            null,

        details:
            error?.details ??
            null,

        requestId:
            error?.requestId ??
            null,
    }
}

/* =========================================================
   SECTION HELPERS
   ========================================================= */

function getVisibleSections(sections) {
    if (!Array.isArray(sections)) {
        return EMPTY_SECTIONS
    }

    return sections
        .filter(
            (section) =>
                section &&
                section.enabled !== false
        )
        .sort(
            (first, second) =>
                Number(first.sortOrder ?? 0) -
                Number(second.sortOrder ?? 0)
        )
}

function getSectionItems(section) {
    if (!Array.isArray(section?.items)) {
        return EMPTY_ITEMS
    }

    return section.items
}

function getSectionContent(section) {
    if (
        !section?.content ||
        typeof section.content !== 'object' ||
        Array.isArray(section.content)
    ) {
        return null
    }

    return section.content
}

/* =========================================================
   MAIN HOMEPAGE HOOK

   Options:

   enabled:
       Automatically load homepage data.

   includeDisabled:
       Include disabled sections in the returned data.

   preserveDataOnError:
       Keep previously loaded data if refreshing fails.
   ========================================================= */

export function useHomePage(options = {}) {
    const {
        enabled = true,

        includeDisabled = false,

        preserveDataOnError = true,
    } = options

    /* =====================================================
       STATE
       ===================================================== */

    const [state, setState] = useState(
        INITIAL_STATE
    )

    /* =====================================================
       REQUEST REFERENCES
       ===================================================== */

    const controllerRef = useRef(null)

    const requestIdRef = useRef(0)

    const mountedRef = useRef(false)

    /* =====================================================
       CANCEL ACTIVE REQUEST

       Incrementing the request identifier also prevents
       outdated responses from modifying current state.
       ===================================================== */

    const cancelActiveRequest = useCallback(() => {
        requestIdRef.current += 1

        if (controllerRef.current) {
            controllerRef.current.abort()

            controllerRef.current = null
        }
    }, [])

    /* =====================================================
       COMPONENT LIFECYCLE
       ===================================================== */

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false

            cancelActiveRequest()
        }
    }, [cancelActiveRequest])

    /* =====================================================
       LOAD HOMEPAGE
       ===================================================== */

    const loadHomePage = useCallback(
        async (requestOptions = {}) => {
            if (!mountedRef.current) {
                return null
            }

            const {
                refresh = false,

                clearPreviousData = false,
            } = requestOptions

            /* Cancel any previous request. */

            cancelActiveRequest()

            const controller = new AbortController()

            controllerRef.current = controller

            const requestId =
                requestIdRef.current

            /* Update loading state. */

            setState((previousState) => {
                const shouldKeepData =
                    !clearPreviousData &&
                    previousState.data !== null

                return {
                    ...previousState,

                    data: shouldKeepData
                        ? previousState.data
                        : null,

                    status:
                        refresh && shouldKeepData
                            ? HOME_PAGE_STATUS.REFRESHING
                            : HOME_PAGE_STATUS.LOADING,

                    error: null,
                }
            })

            try {
                const data = await getHomePage({
                    signal: controller.signal,

                    includeDisabled,
                })

                /* Ignore cancelled or outdated responses. */

                if (
                    !mountedRef.current ||
                    controller.signal.aborted ||
                    requestId !== requestIdRef.current
                ) {
                    return null
                }

                setState({
                    data,

                    status: HOME_PAGE_STATUS.SUCCESS,

                    error: null,

                    lastFetchedAt:
                        new Date().toISOString(),
                })

                return data
            } catch (error) {
                /* Ignore cancelled or outdated requests. */

                if (
                    !mountedRef.current ||
                    controller.signal.aborted ||
                    requestId !== requestIdRef.current ||
                    isRequestCancelled(error)
                ) {
                    return null
                }

                const normalizedError =
                    normalizeError(error)

                setState((previousState) => ({
                    ...previousState,

                    data: preserveDataOnError
                        ? previousState.data
                        : null,

                    status: HOME_PAGE_STATUS.ERROR,

                    error: normalizedError,
                }))

                return null
            } finally {
                /* Only clear the current controller. */

                if (
                    controllerRef.current === controller
                ) {
                    controllerRef.current = null
                }
            }
        },
        [
            cancelActiveRequest,

            includeDisabled,

            preserveDataOnError,
        ]
    )

    /* =====================================================
       AUTOMATIC INITIAL REQUEST
       ===================================================== */

    useEffect(() => {
        if (!enabled) {
            return undefined
        }

        /*
         * Schedule the initial request outside the
         * synchronous effect body.
         *
         * This also avoids unnecessary requests during
         * React StrictMode's development lifecycle.
         */

        let active = true

        queueMicrotask(() => {
            if (
                active &&
                mountedRef.current
            ) {
                void loadHomePage({
                    clearPreviousData: true,
                })
            }
        })

        return () => {
            active = false

            cancelActiveRequest()
        }
    }, [
        enabled,

        loadHomePage,

        cancelActiveRequest,
    ])

    /* =====================================================
       REFRESH HOMEPAGE

       Keep existing content visible while retrieving
       the latest published homepage information.
       ===================================================== */

    const refresh = useCallback(() => {
        return loadHomePage({
            refresh: true,

            clearPreviousData: false,
        })
    }, [loadHomePage])

    /* =====================================================
       RETRY FAILED REQUEST
       ===================================================== */

    const retry = useCallback(() => {
        return loadHomePage({
            refresh: true,

            clearPreviousData: false,
        })
    }, [loadHomePage])

    /* =====================================================
       RELOAD HOMEPAGE

       Clear existing content and perform a fresh load.
       ===================================================== */

    const reload = useCallback(() => {
        return loadHomePage({
            refresh: false,

            clearPreviousData: true,
        })
    }, [loadHomePage])

    /* =====================================================
       RESET HOMEPAGE STATE
       ===================================================== */

    const reset = useCallback(() => {
        cancelActiveRequest()

        if (mountedRef.current) {
            setState(INITIAL_STATE)
        }
    }, [cancelActiveRequest])

    /* =====================================================
       NORMALIZED HOMEPAGE DATA
       ===================================================== */

    const home = state.data

    const seo = home?.seo ?? null

    const sections = Array.isArray(home?.sections)
        ? home.sections
        : EMPTY_SECTIONS

    /* =====================================================
       VISIBLE SECTIONS
       ===================================================== */

    const visibleSections = useMemo(
        () => getVisibleSections(sections),
        [sections]
    )

    /* =====================================================
       SECTION LOOKUP MAP
       ===================================================== */

    const sectionMap = useMemo(() => {
        const map = new Map()

        for (const section of sections) {
            if (section?.key) {
                map.set(
                    section.key,
                    section
                )
            }
        }

        return map
    }, [sections])

    /* =====================================================
       GET INDIVIDUAL SECTION
       ===================================================== */

    const getSection = useCallback(
        (sectionKey) => {
            return sectionMap.get(sectionKey) ||
                null
        },
        [sectionMap]
    )

    /* =====================================================
       GET INDIVIDUAL SECTION CONTENT
       ===================================================== */

    const getContent = useCallback(
        (sectionKey) => {
            const section = getSection(
                sectionKey
            )

            return getSectionContent(
                section
            )
        },
        [getSection]
    )

    /* =====================================================
       GET INDIVIDUAL SECTION ITEMS
       ===================================================== */

    const getItems = useCallback(
        (sectionKey) => {
            const section = getSection(
                sectionKey
            )

            return getSectionItems(
                section
            )
        },
        [getSection]
    )

    /* =====================================================
       CHECK SECTION VISIBILITY
       ===================================================== */

    const isSectionEnabled = useCallback(
        (sectionKey) => {
            const section = getSection(
                sectionKey
            )

            return Boolean(
                section &&
                section.enabled !== false
            )
        },
        [getSection]
    )

    /* =====================================================
       CHECK SECTION COLLECTION ERROR
       ===================================================== */

    const hasSectionError = useCallback(
        (sectionKey) => {
            const section = getSection(
                sectionKey
            )

            return (
                section?.collectionError === true
            )
        },
        [getSection]
    )

    /* =====================================================
       INDIVIDUAL HOMEPAGE SECTIONS
       ===================================================== */

    const heroSection = getSection(
        HOME_SECTION_KEYS.HERO
    )

    const benefitsSection = getSection(
        HOME_SECTION_KEYS.BENEFITS
    )

    const featuredBooksSection = getSection(
        HOME_SECTION_KEYS.FEATURED_BOOKS
    )

    const wellnessProgramsSection = getSection(
        HOME_SECTION_KEYS.WELLNESS_PROGRAMS
    )

    const latestBlogSection = getSection(
        HOME_SECTION_KEYS.LATEST_BLOG
    )

    const aboutPreviewSection = getSection(
        HOME_SECTION_KEYS.ABOUT_PREVIEW
    )

    const newsletterSection = getSection(
        HOME_SECTION_KEYS.NEWSLETTER
    )

    /* =====================================================
       HOMEPAGE COLLECTIONS
       ===================================================== */

    const featuredBooks = getSectionItems(
        featuredBooksSection
    )

    const wellnessPrograms = getSectionItems(
        wellnessProgramsSection
    )

    const latestArticles = getSectionItems(
        latestBlogSection
    )

    const benefits = Array.isArray(
        benefitsSection?.content?.items
    )
        ? benefitsSection.content.items
        : EMPTY_ITEMS

    /* =====================================================
       SECTION CONTENT
       ===================================================== */

    const heroContent = getSectionContent(
        heroSection
    )

    const benefitsContent = getSectionContent(
        benefitsSection
    )

    const featuredBooksContent = getSectionContent(
        featuredBooksSection
    )

    const wellnessProgramsContent = getSectionContent(
        wellnessProgramsSection
    )

    const latestBlogContent = getSectionContent(
        latestBlogSection
    )

    const aboutPreviewContent = getSectionContent(
        aboutPreviewSection
    )

    const newsletterContent = getSectionContent(
        newsletterSection
    )

    /* =====================================================
       COLLECTION ERROR MANAGEMENT
       ===================================================== */

    const collectionErrors = useMemo(() => {
        return visibleSections
            .filter(
                (section) =>
                    section.collectionError === true
            )
            .map((section) => ({
                key: section.key,

                id: section.id,

                message:
                    'This section could not be loaded.',
            }))
    }, [visibleSections])

    const hasCollectionErrors = useMemo(
        () => hasHomeCollectionErrors({
            sections: visibleSections,
        }),
        [visibleSections]
    )

    /* =====================================================
       REQUEST STATE
       ===================================================== */

    const isIdle =
        state.status === HOME_PAGE_STATUS.IDLE

    const isLoading =
        state.status === HOME_PAGE_STATUS.LOADING ||
        (enabled && isIdle)

    const isRefreshing =
        state.status === HOME_PAGE_STATUS.REFRESHING

    const isSuccess =
        state.status === HOME_PAGE_STATUS.SUCCESS

    const isError =
        state.status === HOME_PAGE_STATUS.ERROR

    const isFetching =
        isLoading || isRefreshing

    const hasData =
        home !== null

    const isInitialLoading =
        isLoading && !hasData

    const hasFatalError =
        isError && !hasData

    const hasRefreshError =
        isError && hasData

    const isEmpty =
        isSuccess &&
        visibleSections.length === 0

    /* =====================================================
       HOMEPAGE METADATA
       ===================================================== */

    const metadata = useMemo(() => ({
        version:
            home?.version ?? null,

        updatedAt:
            home?.updatedAt ?? null,

        lastFetchedAt:
            state.lastFetchedAt,

        totalSections:
            sections.length,

        visibleSectionCount:
            visibleSections.length,

        collectionErrorCount:
            collectionErrors.length,
    }), [
        home,

        state.lastFetchedAt,

        sections.length,

        visibleSections.length,

        collectionErrors.length,
    ])

    /* =====================================================
       FIND SECTION USING SERVICE HELPER

       Available for consumers working with the
       complete normalized homepage response.
       ===================================================== */

    const findSection = useCallback(
        (sectionKey) => {
            return findHomeSection(
                home,
                sectionKey
            )
        },
        [home]
    )

    /* =====================================================
       PUBLIC HOOK INTERFACE
       ===================================================== */

    return {
        /* Complete homepage data */

        home,

        data: home,

        seo,

        metadata,

        /* Section collections */

        sections,

        visibleSections,

        /* Individual sections */

        heroSection,

        benefitsSection,

        featuredBooksSection,

        wellnessProgramsSection,

        latestBlogSection,

        aboutPreviewSection,

        newsletterSection,

        /* Individual section content */

        heroContent,

        benefitsContent,

        featuredBooksContent,

        wellnessProgramsContent,

        latestBlogContent,

        aboutPreviewContent,

        newsletterContent,

        /* Catalogue collections */

        featuredBooks,

        wellnessPrograms,

        latestArticles,

        benefits,

        /* Request status */

        status: state.status,

        error: state.error,

        isIdle,

        isLoading,

        isInitialLoading,

        isRefreshing,

        isFetching,

        isSuccess,

        isError,

        isEmpty,

        hasData,

        hasFatalError,

        hasRefreshError,

        /* Collection errors */

        collectionErrors,

        hasCollectionErrors,

        /* Section helpers */

        getSection,

        getContent,

        getItems,

        findSection,

        isSectionEnabled,

        hasSectionError,

        /* Request actions */

        refresh,

        retry,

        reload,

        reset,
    }
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default useHomePage
