/* =========================================================
   SUE — Books, Wellness & Growth
   Reusable Page Content Hooks
   File: src/hooks/usePageContent.js
   ========================================================= */

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    getPageContent,
} from '../services/content.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

import {
    appConfig,
    contentConfig,
    seoConfig,
    IS_DEVELOPMENT,
} from '../config/env.js'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEVELOPMENT_MODE =
    IS_DEVELOPMENT

const DEVELOPMENT_FALLBACK_ENABLED =
    contentConfig.previewEnabled

const CONTENT_ENABLED =
    contentConfig.enabled

/* =========================================================
   CONTENT STATUS
   ========================================================= */

export const PAGE_CONTENT_STATUS = Object.freeze({
    DISABLED: 'disabled',

    IDLE: 'idle',

    LOADING: 'loading',

    REFRESHING: 'refreshing',

    READY: 'ready',

    EMPTY: 'empty',

    ERROR: 'error',

    UNAVAILABLE: 'unavailable',
})

/* =========================================================
   RESERVED PAGE PROPERTIES
   ========================================================= */

const RESERVED_PAGE_KEYS = new Set([
    'id',
    'key',
    'page',
    'slug',
    'title',
    'description',
    'seo',
    'metadata',
    'settings',
    'status',
    'enabled',
    'visible',
    'published',
    'version',
    'createdAt',
    'updatedAt',
    'publishedAt',
    'effectiveAt',
    'effectiveDate',
    'isMock',
    'isPreview',
    'isAuthoritative',
    'configuration',
    'statistics',
])

const LEGAL_PAGE_KEYS = new Set([
    'privacy-policy',
    'terms',
])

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

function hasOwnProperty(object, key) {
    return Object.prototype.hasOwnProperty.call(
        object,
        key
    )
}

function normalizeText(
    value,
    fallback = '',
    maximumLength = 5000
) {
    return typeof value === 'string'
        ? value.trim().slice(0, maximumLength)
        : fallback
}

function normalizeBoolean(
    value,
    fallback = true
) {
    if (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    ) {
        return true
    }

    if (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    ) {
        return false
    }

    return fallback
}

function normalizeSortOrder(
    value,
    fallback = 0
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

    return Number.isFinite(number)
        ? number
        : fallback
}

function normalizeDate(value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        return null
    }

    const timestamp = Date.parse(value)

    return Number.isFinite(timestamp)
        ? new Date(timestamp).toISOString()
        : null
}

/* =========================================================
   PAGE KEY NORMALIZATION
   ========================================================= */

export function normalizePageContentKey(value) {
    if (typeof value !== 'string') {
        return ''
    }

    const key = value
        .trim()
        .toLowerCase()
        .replace(/^\/+|\/+$/g, '')
        .replace(/[\s_]+/g, '-')

    if (!key) {
        return ''
    }

    const aliases = {
        homepage: 'home',

        'about-us': 'about',

        'contact-us': 'contact',

        'frequently-asked-questions': 'faq',

        'delivery-and-returns': 'delivery-returns',

        privacy: 'privacy-policy',

        'terms-and-conditions': 'terms',

        'terms-conditions': 'terms',

        'support-centre': 'support',

        'support-center': 'support',

        '404': 'not-found',

        'page-not-found': 'not-found',

        'wellness-programs': 'programs',
    }

    const normalizedKey =
        aliases[key] ?? key

    return /^[a-z0-9-]{1,100}$/.test(
        normalizedKey
    )
        ? normalizedKey
        : ''
}

/* =========================================================
   SECTION KEY NORMALIZATION
   ========================================================= */

function normalizeSectionKey(value) {
    const key = normalizeText(
        value,
        '',
        100
    )

    return /^[a-zA-Z0-9_-]+$/.test(key)
        ? key
        : ''
}

/* =========================================================
   CONTENT ERRORS
   ========================================================= */

export class PageContentError extends Error {
    constructor(
        message,
        {
            code = 'PAGE_CONTENT_ERROR',

            status = null,

            cause = null,
        } = {}
    ) {
        super(message)

        this.name = 'PageContentError'

        this.code = code

        this.status = status

        this.cause = cause
    }
}

/* =========================================================
   ERROR MESSAGES
   ========================================================= */

export function getPageContentErrorMessage(error) {
    if (isRequestCancelled(error)) {
        return 'The content request was cancelled.'
    }

    switch (error?.code) {
        case 'INVALID_PAGE_KEY':
            return 'The requested page is invalid.'

        case 'INVALID_PAGE_CONTENT':
            return 'The website received invalid page content.'

        case 'PAGE_CONTENT_DISABLED':
            return 'This page is currently unavailable.'

        case 'PAGE_CONTENT_UNPUBLISHED':
            return 'This page has not yet been published.'

        case 'LEGAL_CONTENT_UNAVAILABLE':
            return 'An approved policy is not currently available.'

        case 'MOCK_CONTENT_NOT_ALLOWED':
            return 'Development content is unavailable.'

        case 'PAGE_CONTENT_NOT_FOUND':
            return 'The requested page content could not be found.'

        default:
            break
    }

    if (error?.status === 404) {
        return 'The requested page content could not be found.'
    }

    if (error?.status === 429) {
        return 'Too many requests. Please try again shortly.'
    }

    if (error?.status >= 500) {
        return 'Website content is temporarily unavailable.'
    }

    return 'Unable to load page content. Please try again.'
}

/* =========================================================
   PUBLICATION VALIDATION
   ========================================================= */

function isVisibleContent(content) {
    if (!isObject(content)) {
        return false
    }

    if (
        !normalizeBoolean(content.enabled) ||
        !normalizeBoolean(content.visible) ||
        !normalizeBoolean(content.published)
    ) {
        return false
    }

    const status = normalizeText(
        content.status,
        '',
        40
    ).toLowerCase()

    if (
        status &&
        !['published', 'active'].includes(status)
    ) {
        return false
    }

    return true
}

function isEffectiveContent(
    content,
    timestamp
) {
    const date =
        content.effectiveDate ??
        content.effectiveAt

    if (date) {
        const effectiveAt = Date.parse(date)

        if (
            !Number.isFinite(effectiveAt) ||
            effectiveAt > timestamp
        ) {
            return false
        }
    }

    if (content.publishedAt) {
        const publishedAt = Date.parse(
            content.publishedAt
        )

        if (
            !Number.isFinite(publishedAt) ||
            publishedAt > timestamp
        ) {
            return false
        }
    }

    return true
}

/* =========================================================
   INTERNAL URL NORMALIZATION
   ========================================================= */

function normalizeInternalPath(value) {
    const path = normalizeText(
        value,
        '',
        2000
    )

    if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        path.includes('\\') ||
        Array.from(path).some(
            (character) =>
                character.charCodeAt(0) < 32 ||
                character.charCodeAt(0) === 127
        )
    ) {
        return ''
    }

    try {
        const url = new URL(
            path,
            'https://sue.invalid'
        )

        if (
            url.origin !== 'https://sue.invalid'
        ) {
            return ''
        }

        return (
            url.pathname +
            url.search +
            url.hash
        )
    } catch {
        return ''
    }
}

/* =========================================================
   SECTION NORMALIZATION
   ========================================================= */

export function normalizePageSection(
    section,
    fallbackKey = '',
    index = 0
) {
    if (Array.isArray(section)) {
        section = {
            id: fallbackKey,

            key: fallbackKey,

            enabled: true,

            items: section,
        }
    }

    if (!isObject(section)) {
        return null
    }

    const key = normalizeSectionKey(
        section.key ||
        section.slug ||
        fallbackKey ||
        section.id
    )

    if (!key) {
        return null
    }

    const content = isObject(section.content)
        ? {
            ...section,

            ...section.content,
        }
        : {
            ...section,
        }

    const enabled =
        isVisibleContent(section) &&
        isVisibleContent(content)

    return {
        key,

        id: normalizeText(
            section.id ?? content.id,
            key,
            128
        ),

        title: normalizeText(
            content.title ??
            content.heading,
            '',
            300
        ),

        enabled,

        visible: enabled,

        sortOrder: normalizeSortOrder(
            section.sortOrder ??
            content.sortOrder,
            (index + 1) * 10
        ),

        content,
    }
}

/* =========================================================
   SECTION EXTRACTION
   ========================================================= */

export function extractPageContentSections(
    pageContent,
    {
        includeDisabled = false,
    } = {}
) {
    if (!isObject(pageContent)) {
        return []
    }

    let sections = []

    if (Array.isArray(pageContent.sections)) {
        sections = pageContent.sections.map(
            (section, index) =>
                normalizePageSection(
                    section,
                    '',
                    index
                )
        )
    } else if (isObject(pageContent.sections)) {
        sections = Object.entries(
            pageContent.sections
        ).map(([key, section], index) =>
            normalizePageSection(
                section,
                key,
                index
            )
        )
    } else {
        sections = Object.entries(
            pageContent
        )
            .filter(
                ([key, section]) =>
                    !RESERVED_PAGE_KEYS.has(key) &&
                    (
                        isObject(section) ||
                        Array.isArray(section)
                    )
            )
            .map(
                ([key, section], index) =>
                    normalizePageSection(
                        section,
                        key,
                        index
                    )
            )
    }

    const seen = new Set()

    return sections
        .filter(Boolean)
        .filter((section) => {
            if (seen.has(section.key)) {
                return false
            }

            seen.add(section.key)

            return true
        })
        .filter(
            (section) =>
                includeDisabled ||
                section.enabled
        )
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
}

/* =========================================================
   ROBOTS NORMALIZATION
   ========================================================= */

function normalizeRobots(value) {
    if (isObject(value)) {
        return {
            index:
                value.index !== false,

            follow:
                value.follow !== false,
        }
    }

    if (typeof value === 'string') {
        const directives = value
            .toLowerCase()
            .split(/[,\s]+/)

        return {
            index:
                !directives.includes('noindex') &&
                !directives.includes('none'),

            follow:
                !directives.includes('nofollow') &&
                !directives.includes('none'),
        }
    }

    return {
        index: true,

        follow: true,
    }
}

/* =========================================================
   SEO NORMALIZATION
   ========================================================= */

export function normalizePageSeo(
    seo,
    pageContent = {},
    {
        preview = false,

        pageKey = '',
    } = {}
) {
    const source = isObject(seo)
        ? seo
        : {}

    const robots = normalizeRobots(
        source.robots
    )

    if (
        preview ||
        pageKey === 'not-found'
    ) {
        robots.index = false
    }

    return {
        title: normalizeText(
            source.title ??
            pageContent.seoTitle ??
            pageContent.title ??
            pageContent.hero?.title,
            '',
            200
        ),

        description: normalizeText(
            source.description ??
            source.metaDescription ??
            pageContent.description ??
            pageContent.hero?.description,
            '',
            500
        ),

        keywords: Array.isArray(source.keywords)
            ? source.keywords
                .filter(
                    (keyword) =>
                        typeof keyword === 'string'
                )
                .map(
                    (keyword) =>
                        normalizeText(
                            keyword,
                            '',
                            100
                        )
                )
                .filter(Boolean)
                .slice(0, 30)
            : [],

        canonicalPath: normalizeInternalPath(
            source.canonicalPath ??
            source.canonicalUrl
        ),

        robots,

        openGraph: {
            title: normalizeText(
                source.openGraph?.title ??
                source.ogTitle ??
                source.title,
                '',
                200
            ),

            description: normalizeText(
                source.openGraph?.description ??
                source.ogDescription ??
                source.description,
                '',
                500
            ),

            image: normalizeInternalPath(
                source.openGraph?.image ??
                source.ogImage
            ),

            type: normalizeText(
                source.openGraph?.type,
                'website',
                40
            ),
        },
    }
}

/* =========================================================
   PAGE DOCUMENT NORMALIZATION
   ========================================================= */

export function normalizePageContentDocument(
    payload,
    {
        pageKey = '',

        allowPreview = false,

        includeDisabled = false,

        source = 'service',

        timestamp,
    } = {}
) {
    if (!isObject(payload)) {
        throw new PageContentError(
            'Invalid page content.',
            {
                code: 'INVALID_PAGE_CONTENT',
            }
        )
    }

    const content = isObject(payload.content)
        ? payload.content
        : payload

    const metadata = isObject(payload.metadata)
        ? payload.metadata
        : {}

    const isMock =
        source === 'fallback' ||
        payload.isMock === true ||
        content.isMock === true

    const isPreview =
        isMock ||
        payload.isPreview === true ||
        content.isPreview === true

    const previewAllowed =
        DEVELOPMENT_MODE &&
        allowPreview

    if (
        isPreview &&
        !previewAllowed
    ) {
        throw new PageContentError(
            'Development content is not allowed.',
            {
                code: 'MOCK_CONTENT_NOT_ALLOWED',
            }
        )
    }

    const declaredPage =
        payload.page ??
        payload.slug ??
        content.slug

    if (
        declaredPage &&
        normalizePageContentKey(declaredPage) !==
        pageKey
    ) {
        throw new PageContentError(
            'The response belongs to another page.',
            {
                code: 'INVALID_PAGE_CONTENT',
            }
        )
    }

    const publication = {
        ...metadata,

        ...content,
    }

    const status = normalizeText(
        publication.status,
        '',
        40
    ).toLowerCase()

    const enabled =
        normalizeBoolean(payload.enabled) &&
        normalizeBoolean(payload.visible) &&
        normalizeBoolean(content.enabled) &&
        normalizeBoolean(content.visible)

    if (!enabled) {
        throw new PageContentError(
            'The page is disabled.',
            {
                code: 'PAGE_CONTENT_DISABLED',
            }
        )
    }

    const effective =
        isEffectiveContent(
            publication,
            timestamp ?? Date.now()
        )

    const published =
        isVisibleContent(payload) &&
        isVisibleContent(publication) &&
        effective

    const sections =
        extractPageContentSections(
            content,
            {
                includeDisabled,
            }
        )

    const visibleSections =
        sections.filter(
            (section) =>
                section.enabled
        )

    const version = normalizeText(
        publication.version,
        '',
        100
    ) || null

    const effectiveDate = normalizeDate(
        publication.effectiveDate ??
        publication.effectiveAt
    )

    const isLegalPage =
        LEGAL_PAGE_KEYS.has(pageKey)

    const approvedLegalContent =
        !isPreview &&
        published &&
        status === 'published' &&
        Boolean(version) &&
        Boolean(effectiveDate) &&
        visibleSections.length > 0

    if (
        isLegalPage &&
        !approvedLegalContent &&
        !(previewAllowed && isPreview)
    ) {
        throw new PageContentError(
            'An approved policy is unavailable.',
            {
                code: 'LEGAL_CONTENT_UNAVAILABLE',
            }
        )
    }

    if (
        !published &&
        !(previewAllowed && isPreview)
    ) {
        throw new PageContentError(
            'The page is unpublished.',
            {
                code: 'PAGE_CONTENT_UNPUBLISHED',
            }
        )
    }

    const seo = normalizePageSeo(
        payload.seo ??
        content.seo,

        content,

        {
            pageKey,

            preview:
                isPreview ||
                !published,
        }
    )

    return {
        page: pageKey,

        slug: pageKey,

        content,

        sections,

        visibleSections,

        seo,

        settings: isObject(content.settings)
            ? content.settings
            : {},

        metadata: {
            id:
                publication.id ??
                null,

            status:
                status ||
                null,

            version,

            effectiveDate,

            updatedAt: normalizeDate(
                publication.updatedAt
            ),

            publishedAt: normalizeDate(
                publication.publishedAt
            ),

            source,
        },

        enabled: true,

        published,

        isMock,

        isPreview,

        isLegalPage,

        isApprovedLegalContent:
            approvedLegalContent,

        hasContent:
            visibleSections.length > 0 ||
            Boolean(content.title) ||
            Boolean(content.description),
    }
}

/* =========================================================
   GET SECTION FROM DOCUMENT
   ========================================================= */

export function findPageContentSection(
    document,
    sectionKey,
    {
        includeDisabled = false,
    } = {}
) {
    const key = normalizeSectionKey(
        sectionKey
    )

    if (
        !key ||
        !Array.isArray(document?.sections)
    ) {
        return null
    }

    return document.sections.find(
        (section) =>
            (
                section.key === key ||
                section.id === key
            ) &&
            (
                includeDisabled ||
                section.enabled
            )
    ) ?? null
}

/* =========================================================
   SECTION ITEMS
   ========================================================= */

export function getVisibleContentItems(
    items,
    {
        includeDisabled = false,
    } = {}
) {
    if (!Array.isArray(items)) {
        return []
    }

    return items
        .map((item, index) => ({
            item,

            index,

            sortOrder: normalizeSortOrder(
                item?.sortOrder,
                (index + 1) * 10
            ),
        }))
        .filter(({ item }) => {
            if (
                item === null ||
                item === undefined
            ) {
                return false
            }

            if (!isObject(item)) {
                return typeof item === 'string'
            }

            return (
                includeDisabled ||
                isVisibleContent(item)
            )
        })
        .sort(
            (first, second) =>
                (
                    first.sortOrder -
                    second.sortOrder
                ) ||
                (
                    first.index -
                    second.index
                )
        )
        .map(
            ({ item }) =>
                item
        )
}

/* =========================================================
   EMPTY REQUEST STATE
   ========================================================= */

function createRequestState() {
    return {
        pageKey: '',

        requestVersion: -1,

        document: null,

        error: null,

        fallbackError: null,

        lastFetchedAt: null,

        usedFallback: false,
    }
}

/* =========================================================
   SEO DOM HELPERS
   ========================================================= */

function setMetaTag(
    attribute,
    name,
    value
) {
    if (!value) {
        return () => { }
    }

    let element =
        document.head.querySelector(
            `meta[${attribute}="${name}"]`
        )

    const created = !element

    if (!element) {
        element =
            document.createElement('meta')

        element.setAttribute(
            attribute,
            name
        )

        document.head.appendChild(
            element
        )
    }

    const previousContent =
        element.getAttribute('content')

    element.setAttribute(
        'content',
        value
    )

    return () => {
        if (
            element.getAttribute('content') !==
            value
        ) {
            return
        }

        if (created) {
            element.remove()
        } else if (
            previousContent === null
        ) {
            element.removeAttribute(
                'content'
            )
        } else {
            element.setAttribute(
                'content',
                previousContent
            )
        }
    }
}

/* =========================================================
   CANONICAL URL
   ========================================================= */

function setCanonicalLink(path) {
    if (!path) {
        return () => { }
    }

    const href = new URL(
        path,
        window.location.origin
    ).href

    let element =
        document.head.querySelector(
            'link[rel="canonical"]'
        )

    const created = !element

    if (!element) {
        element =
            document.createElement('link')

        element.setAttribute(
            'rel',
            'canonical'
        )

        document.head.appendChild(
            element
        )
    }

    const previousHref =
        element.getAttribute('href')

    element.setAttribute(
        'href',
        href
    )

    return () => {
        if (
            element.getAttribute('href') !== href
        ) {
            return
        }

        if (created) {
            element.remove()
        } else if (
            previousHref === null
        ) {
            element.removeAttribute(
                'href'
            )
        } else {
            element.setAttribute(
                'href',
                previousHref
            )
        }
    }
}

/* =========================================================
   PAGE SEO HOOK
   ========================================================= */

export function usePageSeo(
    seo,
    {
        enabled = true,

        siteName = appConfig.name,

        noIndex = false,
    } = {}
) {
    const title = seo?.title ?? ''

    const description =
        seo?.description ?? ''

    const canonicalPath =
        seo?.canonicalPath ?? ''

    const index =
        seoConfig.indexingEnabled &&
        !noIndex &&
        seo?.robots?.index !== false

    const follow =
        seoConfig.indexingEnabled &&
        seo?.robots?.follow !== false

    const ogTitle =
        seo?.openGraph?.title ?? ''

    const ogDescription =
        seo?.openGraph?.description ?? ''

    const ogImage =
        seo?.openGraph?.image ?? ''

    const ogType =
        seo?.openGraph?.type ?? 'website'

    const keywords =
        Array.isArray(seo?.keywords)
            ? seo.keywords.join(', ')
            : ''

    useEffect(() => {
        if (
            !enabled ||
            typeof document === 'undefined'
        ) {
            return undefined
        }

        const cleanup = []

        const previousTitle =
            document.title

        let nextTitle = title

        if (
            nextTitle &&
            siteName &&
            !nextTitle
                .toLowerCase()
                .includes(
                    siteName.toLowerCase()
                )
        ) {
            nextTitle =
                `${nextTitle} | ${siteName}`
        }

        if (nextTitle) {
            document.title = nextTitle

            cleanup.push(() => {
                if (
                    document.title === nextTitle
                ) {
                    document.title =
                        previousTitle
                }
            })
        }

        cleanup.push(
            setMetaTag(
                'name',
                'description',
                description
            )
        )

        cleanup.push(
            setMetaTag(
                'name',
                'keywords',
                keywords
            )
        )

        cleanup.push(
            setMetaTag(
                'name',
                'robots',
                [
                    index
                        ? 'index'
                        : 'noindex',

                    follow
                        ? 'follow'
                        : 'nofollow',
                ].join(', ')
            )
        )

        cleanup.push(
            setMetaTag(
                'property',
                'og:title',
                ogTitle || nextTitle
            )
        )

        cleanup.push(
            setMetaTag(
                'property',
                'og:description',
                ogDescription || description
            )
        )

        cleanup.push(
            setMetaTag(
                'property',
                'og:type',
                ogType
            )
        )

        if (ogImage) {
            cleanup.push(
                setMetaTag(
                    'property',
                    'og:image',
                    new URL(
                        ogImage,
                        window.location.origin
                    ).href
                )
            )
        }

        cleanup.push(
            setCanonicalLink(
                canonicalPath
            )
        )

        return () => {
            cleanup
                .reverse()
                .forEach(
                    (restore) =>
                        restore()
                )
        }
    }, [
        enabled,
        siteName,
        title,
        description,
        canonicalPath,
        index,
        follow,
        ogTitle,
        ogDescription,
        ogImage,
        ogType,
        keywords,
    ])
}

/* =========================================================
   MAIN PAGE CONTENT HOOK
   ========================================================= */

export function usePageContent(
    page,
    {
        enabled = true,

        content: providedContent,

        fallbackContent = null,

        allowFallback =
        DEVELOPMENT_FALLBACK_ENABLED,

        allowPreview =
        DEVELOPMENT_FALLBACK_ENABLED,

        includeDisabled = false,

        applySeo = false,

        refreshOnReconnect = true,

        refreshOnFocus = false,

        keepPreviousContent = true,
    } = {}
) {
    const pageKey =
        normalizePageContentKey(page)

    const serviceEnabled =
        enabled &&
        CONTENT_ENABLED

    const hasProvidedContent =
        providedContent !== undefined &&
        providedContent !== null

    const canUseFallback =
        contentConfig.previewEnabled &&
        allowFallback === true

    const canUsePreview =
        contentConfig.previewEnabled &&
        allowPreview === true

    const [
        requestVersion,
        setRequestVersion,
    ] = useState(0)

    const [
        requestState,
        setRequestState,
    ] = useState(
        createRequestState
    )

    /* =====================================================
       REQUEST REFRESH
       ===================================================== */

    const refresh = useCallback(() => {
        if (
            !serviceEnabled ||
            !pageKey ||
            hasProvidedContent
        ) {
            return false
        }

        setRequestVersion(
            (previous) =>
                previous + 1
        )

        return true
    }, [
        serviceEnabled,
        pageKey,
        hasProvidedContent,
    ])

    /* =====================================================
       PROVIDED CONTENT
       ===================================================== */

    const [
        providedState,
        setProvidedState,
    ] = useState(null)

    useEffect(() => {
        if (
            !hasProvidedContent ||
            !serviceEnabled ||
            !pageKey
        ) {
            return
        }

        let active = true

        Promise.resolve().then(() => {
            if (!active) {
                return
            }

            try {
                const normalizedDocument =
                    normalizePageContentDocument(
                        providedContent,
                        {
                            pageKey,

                            allowPreview:
                                canUsePreview,

                            includeDisabled,

                            source: 'provided',

                            timestamp:
                                Date.now(),
                        }
                    )

                setProvidedState({
                    pageKey,

                    input:
                        providedContent,

                    document:
                        normalizedDocument,

                    error: null,

                    allowPreview:
                        canUsePreview,

                    includeDisabled,
                })
            } catch (error) {
                setProvidedState({
                    pageKey,

                    input:
                        providedContent,

                    document: null,

                    error,

                    allowPreview:
                        canUsePreview,

                    includeDisabled,
                })
            }
        })

        return () => {
            active = false
        }
    }, [
        pageKey,
        providedContent,
        hasProvidedContent,
        serviceEnabled,
        canUsePreview,
        includeDisabled,
    ])

    /* =====================================================
       REMOTE CONTENT REQUEST
       ===================================================== */

    useEffect(() => {
        if (
            !serviceEnabled ||
            !pageKey ||
            hasProvidedContent
        ) {
            return undefined
        }

        const controller =
            new AbortController()

        let active = true

        async function loadContent() {
            try {
                const payload =
                    await getPageContent(
                        pageKey,
                        {
                            signal:
                                controller.signal,

                            refresh:
                                requestVersion > 0,
                        }
                    )

                if (
                    !active ||
                    controller.signal.aborted
                ) {
                    return
                }

                const normalizedDocument =
                    normalizePageContentDocument(
                        payload,
                        {
                            pageKey,

                            allowPreview:
                                canUsePreview,

                            includeDisabled,

                            source: 'service',

                            timestamp:
                                Date.now(),
                        }
                    )

                setRequestState({
                    pageKey,

                    requestVersion,

                    document:
                        normalizedDocument,

                    error: null,

                    fallbackError: null,

                    lastFetchedAt:
                        new Date().toISOString(),

                    usedFallback: false,
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                let fallbackError = null

                if (
                    canUseFallback &&
                    isObject(fallbackContent)
                ) {
                    try {
                        const normalizedFallback =
                            normalizePageContentDocument(
                                {
                                    ...fallbackContent,

                                    isMock: true,

                                    isPreview: true,
                                },
                                {
                                    pageKey,

                                    allowPreview:
                                        canUsePreview,

                                    includeDisabled,

                                    source: 'fallback',

                                    timestamp:
                                        Date.now(),
                                }
                            )

                        setRequestState({
                            pageKey,

                            requestVersion,

                            document:
                                normalizedFallback,

                            error: null,

                            fallbackError:
                                error,

                            lastFetchedAt:
                                null,

                            usedFallback: true,
                        })

                        return
                    } catch (normalizationError) {
                        fallbackError =
                            normalizationError
                    }
                }

                setRequestState({
                    pageKey,

                    requestVersion,

                    document: null,

                    error,

                    fallbackError,

                    lastFetchedAt: null,

                    usedFallback: false,
                })
            }
        }

        loadContent()

        return () => {
            active = false

            controller.abort()
        }
    }, [
        pageKey,
        serviceEnabled,
        hasProvidedContent,
        requestVersion,
        fallbackContent,
        canUseFallback,
        canUsePreview,
        includeDisabled,
    ])

    /* =====================================================
       REFRESH ON RECONNECTION
       ===================================================== */

    useEffect(() => {
        if (
            !serviceEnabled ||
            !pageKey ||
            hasProvidedContent ||
            !refreshOnReconnect
        ) {
            return undefined
        }

        function handleReconnect() {
            refresh()
        }

        window.addEventListener(
            'online',
            handleReconnect
        )

        return () => {
            window.removeEventListener(
                'online',
                handleReconnect
            )
        }
    }, [
        serviceEnabled,
        pageKey,
        hasProvidedContent,
        refreshOnReconnect,
        refresh,
    ])

    /* =====================================================
       REFRESH ON WINDOW FOCUS
       ===================================================== */

    useEffect(() => {
        if (
            !serviceEnabled ||
            !pageKey ||
            hasProvidedContent ||
            !refreshOnFocus
        ) {
            return undefined
        }

        function handleFocus() {
            refresh()
        }

        window.addEventListener(
            'focus',
            handleFocus
        )

        return () => {
            window.removeEventListener(
                'focus',
                handleFocus
            )
        }
    }, [
        serviceEnabled,
        pageKey,
        hasProvidedContent,
        refreshOnFocus,
        refresh,
    ])

    /* =====================================================
       DERIVED REQUEST STATE
       ===================================================== */

    const matchingRequest =
        requestState.pageKey === pageKey

    const currentRequest =
        matchingRequest &&
        requestState.requestVersion ===
        requestVersion

    const matchingProvidedContent =
        providedState?.pageKey === pageKey &&
        providedState?.input ===
        providedContent &&
        providedState?.allowPreview ===
        canUsePreview &&
        providedState?.includeDisabled ===
        includeDisabled

    const previousDocument =
        matchingRequest &&
            (
                canUsePreview ||
                !requestState.document?.isPreview
            )
            ? requestState.document
            : null

    const document =
        !serviceEnabled ||
            !pageKey
            ? null
            : hasProvidedContent
                ? matchingProvidedContent
                    ? providedState.document
                    : null
                : currentRequest
                    ? previousDocument
                    : keepPreviousContent
                        ? previousDocument
                        : null

    const invalidPageError = useMemo(
        () =>
            pageKey
                ? null
                : new PageContentError(
                    'The page key is invalid.',
                    {
                        code: 'INVALID_PAGE_KEY',
                    }
                ),
        [pageKey]
    )

    const error =
        !serviceEnabled
            ? null
            : invalidPageError
                ? invalidPageError
                : hasProvidedContent
                    ? matchingProvidedContent
                        ? providedState.error
                        : null
                    : currentRequest
                        ? requestState.error
                        : null

    const requestPending =
        serviceEnabled &&
        Boolean(pageKey) &&
        (
            hasProvidedContent
                ? !matchingProvidedContent
                : !currentRequest
        )

    const isLoading =
        requestPending &&
        !document

    const isRefreshing =
        requestPending &&
        Boolean(document)

    const isReady =
        Boolean(document?.hasContent) &&
        !error

    const isEmpty =
        Boolean(document) &&
        !document.hasContent &&
        !requestPending

    const isUnavailable =
        !serviceEnabled ||
        [
            'PAGE_CONTENT_DISABLED',
            'PAGE_CONTENT_UNPUBLISHED',
            'LEGAL_CONTENT_UNAVAILABLE',
            'MOCK_CONTENT_NOT_ALLOWED',
        ].includes(error?.code)

    let status =
        PAGE_CONTENT_STATUS.IDLE

    if (!serviceEnabled) {
        status =
            PAGE_CONTENT_STATUS.DISABLED
    } else if (isUnavailable) {
        status =
            PAGE_CONTENT_STATUS.UNAVAILABLE
    } else if (isLoading) {
        status =
            PAGE_CONTENT_STATUS.LOADING
    } else if (isRefreshing) {
        status =
            PAGE_CONTENT_STATUS.REFRESHING
    } else if (error) {
        status =
            PAGE_CONTENT_STATUS.ERROR
    } else if (isEmpty) {
        status =
            PAGE_CONTENT_STATUS.EMPTY
    } else if (isReady) {
        status =
            PAGE_CONTENT_STATUS.READY
    }

    /* =====================================================
       SECTION ACCESSORS
       ===================================================== */

    const getSection = useCallback(
        (
            sectionKey,
            options = {}
        ) => {
            const section =
                findPageContentSection(
                    document,
                    sectionKey,
                    options
                )

            return section?.content ?? null
        },
        [document]
    )

    const hasSection = useCallback(
        (sectionKey) =>
            Boolean(
                findPageContentSection(
                    document,
                    sectionKey
                )
            ),
        [document]
    )

    const isSectionEnabled = useCallback(
        (sectionKey) =>
            Boolean(
                findPageContentSection(
                    document,
                    sectionKey,
                    {
                        includeDisabled: true,
                    }
                )?.enabled
            ),
        [document]
    )

    const getSectionItems = useCallback(
        (
            sectionKey,
            itemKey = 'items',
            options = {}
        ) => {
            const section =
                findPageContentSection(
                    document,
                    sectionKey,
                    options
                )

            const content =
                section?.content

            if (
                !isObject(content) ||
                !hasOwnProperty(
                    content,
                    itemKey
                )
            ) {
                return []
            }

            return getVisibleContentItems(
                content[itemKey],
                options
            )
        },
        [document]
    )

    /* =====================================================
       SETTINGS ACCESSOR
       ===================================================== */

    const getSetting = useCallback(
        (
            key,
            fallback = null
        ) => {
            const settings =
                document?.settings

            if (
                !isObject(settings) ||
                !hasOwnProperty(
                    settings,
                    key
                )
            ) {
                return fallback
            }

            return settings[key]
        },
        [document]
    )

    /* =====================================================
       SEO
       ===================================================== */

    usePageSeo(
        document?.seo,
        {
            enabled:
                applySeo &&
                serviceEnabled,

            noIndex:
                !document ||
                document.isPreview ||
                !document.published ||
                Boolean(error) ||
                pageKey === 'not-found',
        }
    )

    /* =====================================================
       HOOK RETURN VALUE
       ===================================================== */

    return {
        page: pageKey,

        pageKey,

        enabled:
            serviceEnabled,

        document,

        content:
            document?.content ??
            null,

        data:
            document?.content ??
            null,

        sections:
            document?.sections ??
            [],

        visibleSections:
            document?.visibleSections ??
            [],

        seo:
            document?.seo ??
            null,

        settings:
            document?.settings ??
            {},

        metadata:
            document?.metadata ??
            null,

        status,

        isLoading,

        isRefreshing,

        isFetching:
            requestPending,

        isReady,

        isEmpty,

        isUnavailable,

        hasContent:
            document?.hasContent === true,

        hasError:
            Boolean(error),

        isMock:
            document?.isMock === true,

        isPreview:
            document?.isPreview === true,

        isPublished:
            document?.published === true,

        isApprovedLegalContent:
            document?.isApprovedLegalContent === true,

        isUsingProvidedContent:
            hasProvidedContent,

        isUsingFallback:
            !hasProvidedContent &&
            currentRequest &&
            requestState.usedFallback,

        error,

        errorMessage:
            error
                ? getPageContentErrorMessage(
                    error
                )
                : '',

        fallbackError:
            !hasProvidedContent &&
                currentRequest
                ? requestState.fallbackError
                : null,

        lastFetchedAt:
            !hasProvidedContent &&
                matchingRequest
                ? requestState.lastFetchedAt
                : null,

        getSection,

        getSectionItems,

        hasSection,

        isSectionEnabled,

        getSetting,

        refresh,

        refreshContent: refresh,

        retry: refresh,

        reload: refresh,
    }
}

/* =========================================================
   INDIVIDUAL PAGE SECTION HOOK
   ========================================================= */

export function usePageSection(
    page,
    sectionKey,
    options = {}
) {
    const pageState = usePageContent(
        page,
        {
            ...options,

            applySeo: false,
        }
    )

    const section =
        findPageContentSection(
            pageState.document,
            sectionKey,
            {
                includeDisabled:
                    options.includeDisabled === true,
            }
        )

    const content =
        section?.content ??
        null

    const items =
        getVisibleContentItems(
            content?.items,
            {
                includeDisabled:
                    options.includeDisabled === true,
            }
        )

    return {
        ...pageState,

        sectionKey,

        section,

        pageContent:
            pageState.content,

        content,

        data: content,

        items,

        sectionEnabled:
            section?.enabled === true,

        sectionExists:
            Boolean(section),

        hasContent:
            Boolean(content),

        isEmpty:
            pageState.isReady &&
            !content,
    }
}

/* =========================================================
   LEGAL PAGE CONTENT HOOK
   ========================================================= */

export function useLegalPageContent(
    page,
    options = {}
) {
    const pageKey =
        normalizePageContentKey(page)

    const validLegalPage =
        LEGAL_PAGE_KEYS.has(pageKey)

    const pageState = usePageContent(
        pageKey,
        {
            ...options,

            enabled:
                validLegalPage &&
                options.enabled !== false,

            keepPreviousContent: false,

            refreshOnFocus: true,

            applySeo:
                options.applySeo !== false,
        }
    )

    const metadata =
        pageState.metadata

    return {
        ...pageState,

        isLegalPage:
            validLegalPage,

        version:
            metadata?.version ??
            null,

        effectiveDate:
            metadata?.effectiveDate ??
            null,

        updatedAt:
            metadata?.updatedAt ??
            null,

        publishedAt:
            metadata?.publishedAt ??
            null,

        isApproved:
            pageState.isApprovedLegalContent,

        canDisplayAsOfficialPolicy:
            validLegalPage &&
            pageState.isReady &&
            !pageState.isPreview &&
            pageState.isApprovedLegalContent,
    }
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default usePageContent