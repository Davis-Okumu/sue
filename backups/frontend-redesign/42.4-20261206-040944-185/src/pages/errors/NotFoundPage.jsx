import {
    contentConfig,
    IS_DEVELOPMENT,
} from '../../config/env.js'

import {
    useId,
    useState,
} from 'react'

import {
    Link,
    useNavigate,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    HeartHandshake,
    House,
    Search,
    Compass,
    Newspaper,
    ShoppingBag,
    CircleHelp,
    Mail,
    MapPinOff,
    Headphones,
    RefreshCw,
} from 'lucide-react'

import {
    usePageContent,
    usePageSeo,
    getVisibleContentItems,
} from '../../hooks/usePageContent.js'

import informationalContent from '../../data/informationalContent.js'

import './NotFoundPage.css'
import '../information/EditorialFinish.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEVELOPMENT_MODE =
    IS_DEVELOPMENT

const PREVIEW_ENABLED =
    contentConfig.previewEnabled

const FALLBACK_CONTENT =
    informationalContent['not-found']

const SUPPORTED_SECTIONS = new Set([
    'hero',
    'search',
    'navigation',
    'quicklinks',
    'support',
])

/*
 * Essential recovery content.
 *
 * This is deliberately independent of the content API.
 * Visitors must always have a way to leave a broken URL,
 * even when the backend is unavailable.
 */

const RECOVERY_HERO = {
    errorCode: '404',
    eyebrow: 'PAGE NOT FOUND',
    title: 'This Page Could Not Be Found',
    description:
        'The requested page is unavailable. Return to the homepage to continue exploring SUE.',
    primaryAction: {
        label: 'Back to Home',
        href: '/',
        icon: 'home',
    },
}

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
    fallback = '',
    maximumLength = 2000
) {
    return typeof value === 'string'
        ? value.trim().slice(0, maximumLength)
        : fallback
}

function isDisabled(value) {
    return (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    )
}

function isVisible(value) {
    if (!isObject(value)) {
        return false
    }

    if (
        isDisabled(value.enabled) ||
        isDisabled(value.visible) ||
        isDisabled(value.published)
    ) {
        return false
    }

    const status = normalizeText(
        value.status
    ).toLowerCase()

    return (
        !status ||
        status === 'active' ||
        status === 'published'
    )
}

function normalizePath(value) {
    const path = normalizeText(
        value,
        '',
        1000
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

function normalizeAction(
    value,
    defaultIcon = 'arrow'
) {
    if (!isVisible(value)) {
        return null
    }

    const label = normalizeText(
        value.label ?? value.title,
        '',
        120
    )

    const href = normalizePath(
        value.href ??
        value.path ??
        value.url
    )

    if (!label || !href) {
        return null
    }

    return {
        label,
        href,
        icon: normalizeText(
            value.icon,
            defaultIcon,
            40
        ),
    }
}

/* =========================================================
   SECTION NORMALIZATION
   ========================================================= */

function normalizeSectionKey(value) {
    return normalizeText(value)
        .toLowerCase()
        .replace(/[-_\s]+/g, '')
}

function getPageSections(sections) {
    if (!Array.isArray(sections)) {
        return []
    }

    const seen = new Set()

    return sections
        .filter(
            (section) =>
                section.enabled === true &&
                isVisible(section.content)
        )
        .map((section) => ({
            ...section,
            normalizedKey: normalizeSectionKey(
                section.key
            ),
        }))
        .filter(
            (section) =>
                SUPPORTED_SECTIONS.has(
                    section.normalizedKey
                )
        )
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
        .filter((section) => {
            const key =
                section.normalizedKey === 'quicklinks'
                    ? 'navigation'
                    : section.normalizedKey

            if (seen.has(key)) {
                return false
            }

            seen.add(key)

            return true
        })
}

/* =========================================================
   HERO NORMALIZATION
   ========================================================= */

function normalizeHero(
    source,
    settings
) {
    const content = isObject(source)
        ? source
        : RECOVERY_HERO

    const primaryAction = normalizeAction(
        content.primaryAction,
        'home'
    )

    const secondaryAction = normalizeAction(
        content.secondaryAction,
        'book'
    )

    return {
        /*
         * The semantic error code remains 404.
         * Its visibility is configurable.
         */

        errorCode: '404',

        eyebrow: normalizeText(
            content.eyebrow
        ),

        title: normalizeText(
            content.title ??
            content.heading
        ) || RECOVERY_HERO.title,

        description: normalizeText(
            content.description
        ),

        primaryAction,

        secondaryAction,

        showErrorCode:
            !isDisabled(settings.showErrorCode) &&
            !isDisabled(content.showErrorCode),

        showIllustration:
            !isDisabled(settings.showIllustration) &&
            !isDisabled(content.showIllustration),

        showEyebrow:
            !isDisabled(content.showEyebrow),

        showBackButton:
            !isDisabled(settings.showBackButton),
    }
}

/* =========================================================
   SEARCH NORMALIZATION
   ========================================================= */

function normalizeSearch(source) {
    if (!isVisible(source)) {
        return null
    }

    const path = normalizePath(
        source.path ??
        source.href ??
        '/books'
    )

    const queryParameter = normalizeText(
        source.queryParameter,
        'search',
        40
    )

    if (
        !path ||
        !/^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(
            queryParameter
        )
    ) {
        return null
    }

    const requestedMaximum = Number(
        source.maxLength ?? 120
    )

    const maxLength =
        Number.isFinite(requestedMaximum)
            ? Math.min(
                200,
                Math.max(
                    1,
                    Math.floor(requestedMaximum)
                )
            )
            : 120

    return {
        title: normalizeText(
            source.title,
            'Looking for something specific?'
        ),

        description: normalizeText(
            source.description
        ),

        placeholder: normalizeText(
            source.placeholder,
            'Search books...'
        ),

        buttonLabel: normalizeText(
            source.buttonLabel,
            'Search'
        ),

        accessibleLabel: normalizeText(
            source.accessibleLabel,
            'Search the bookstore'
        ),

        validationMessage: normalizeText(
            source.validationMessage,
            'Enter a book title, author or keyword.'
        ),

        path,

        queryParameter,

        maxLength,
    }
}

/* =========================================================
   NAVIGATION NORMALIZATION
   ========================================================= */

function normalizeNavigation(source) {
    if (!isVisible(source)) {
        return null
    }

    const seen = new Set()

    const items = getVisibleContentItems(
        source.items ?? source.links
    )
        .filter(isObject)
        .filter(isVisible)
        .map((item, index) => {
            const action = isObject(item.action)
                ? normalizeAction(item.action)
                : null

            const href = isObject(item.action)
                ? action?.href ?? ''
                : normalizePath(
                    item.href ??
                    item.path ??
                    item.url
                )

            return {
                id: normalizeText(
                    String(
                        item.id ??
                        item.key ??
                        item.slug ??
                        `destination-${index}`
                    ),
                    '',
                    128
                ),

                title: normalizeText(
                    item.title ??
                    item.label,
                    '',
                    150
                ),

                description: normalizeText(
                    item.description,
                    '',
                    500
                ),

                icon: normalizeText(
                    item.icon,
                    'compass',
                    40
                ),

                href,

                actionLabel: normalizeText(
                    item.actionLabel ??
                    action?.label,
                    'Explore',
                    100
                ),
            }
        })
        .filter(
            (item) =>
                item.title &&
                item.href
        )
        .filter((item) => {
            if (seen.has(item.id)) {
                return false
            }

            seen.add(item.id)

            return true
        })
        .slice(0, 12)

    if (!items.length) {
        return null
    }

    return {
        eyebrow: normalizeText(
            source.eyebrow
        ),

        title: normalizeText(
            source.title,
            'Explore SUE'
        ),

        description: normalizeText(
            source.description
        ),

        items,
    }
}

/* =========================================================
   SUPPORT NORMALIZATION
   ========================================================= */

function normalizeSupport(source) {
    if (!isVisible(source)) {
        return null
    }

    const title = normalizeText(
        source.title
    )

    if (!title) {
        return null
    }

    return {
        title,

        description: normalizeText(
            source.description
        ),

        icon: normalizeText(
            source.icon,
            'wellness'
        ),

        action: normalizeAction(
            source.action ??
            source.primaryAction,
            'help'
        ),

        secondaryAction: normalizeAction(
            source.secondaryAction,
            'mail'
        ),
    }
}

/* =========================================================
   SHARED ICON COMPONENT
   ========================================================= */

function PageIcon({
    name,
    size = 22,
    strokeWidth = 1.7,
}) {
    const props = {
        size,
        strokeWidth,
        'aria-hidden': true,
    }

    switch (
    normalizeText(name).toLowerCase()
    ) {
        case 'home':
        case 'house':
            return <House {...props} />

        case 'book':
        case 'book-open':
        case 'books':
            return <BookOpen {...props} />

        case 'wellness':
        case 'heart':
        case 'heart-handshake':
            return <HeartHandshake {...props} />

        case 'blog':
        case 'newspaper':
        case 'file-text':
            return <Newspaper {...props} />

        case 'shopping':
        case 'shopping-bag':
            return <ShoppingBag {...props} />

        case 'help':
        case 'circle-help':
        case 'faq':
            return <CircleHelp {...props} />

        case 'headphones':
        case 'support':
            return <Headphones {...props} />

        case 'mail':
        case 'contact':
            return <Mail {...props} />

        case 'search':
            return <Search {...props} />

        case 'back':
        case 'arrow-left':
            return <ArrowLeft {...props} />

        case 'arrow':
        case 'arrow-right':
            return <ArrowRight {...props} />

        case 'compass':
        default:
            return <Compass {...props} />
    }
}

/* =========================================================
   SHARED ACTION
   ========================================================= */

function PageAction({
    action,
    secondary = false,
}) {
    if (!action) {
        return null
    }

    return (
        <Link
            to={action.href}
            className={[
                'sue-not-found-button',
                secondary
                    ? 'sue-not-found-button-secondary'
                    : 'sue-not-found-button-primary',
            ].join(' ')}
        >
            <PageIcon
                name={action.icon}
                size={18}
            />

            <span>{action.label}</span>
        </Link>
    )
}

/* =========================================================
   ERROR ILLUSTRATION
   ========================================================= */

function NotFoundIllustration({
    errorCode,
    showErrorCode,
    showIllustration,
}) {
    if (
        !showErrorCode &&
        !showIllustration
    ) {
        return null
    }

    return (
        <div
            className={[
                'sue-not-found-illustration',
                showIllustration ? 'sue-v2-recovery-photo' : '',
            ].filter(Boolean).join(' ')}
            aria-hidden="true"
        >
            {showIllustration && (
                <>
                    <div className="sue-not-found-orbit sue-not-found-orbit-outer" />

                    <div className="sue-not-found-orbit sue-not-found-orbit-inner" />

                    <div className="sue-not-found-decoration sue-not-found-decoration-book">
                        <BookOpen
                            size={29}
                            strokeWidth={1.4}
                        />
                    </div>

                    <div className="sue-not-found-decoration sue-not-found-decoration-compass">
                        <Compass
                            size={25}
                            strokeWidth={1.4}
                        />
                    </div>

                    <div className="sue-not-found-decoration sue-not-found-decoration-search">
                        <Search
                            size={23}
                            strokeWidth={1.4}
                        />
                    </div>
                </>
            )}

            {showErrorCode && (
                <div className="sue-not-found-code">
                    {errorCode}
                </div>
            )}

            {showIllustration && (
                <div className="sue-not-found-location-icon">
                    <MapPinOff
                        size={29}
                        strokeWidth={1.5}
                    />
                </div>
            )}
        </div>
    )
}

/* =========================================================
   HERO
   ========================================================= */

function NotFoundHero({ content }) {
    const hasActions = Boolean(
        content.primaryAction ||
        content.secondaryAction ||
        content.showBackButton
    )

    return (
        <section className="sue-not-found-hero">
            <div className="sue-not-found-container">
                <div className={[
                    'sue-not-found-hero-inner',
                    content.showErrorCode || content.showIllustration ? 'sue-v2-recovery-split' : '',
                ].filter(Boolean).join(' ')}>
                    <div className="sue-v2-recovery-copy">
                        {content.showEyebrow &&
                            content.eyebrow && (
                                <span className="sue-not-found-eyebrow">
                                    {content.eyebrow}
                                </span>
                            )}

                        <h1>{content.title}</h1>

                        {content.description && (
                            <p className="sue-not-found-hero-description">
                                {content.description}
                            </p>
                        )}

                        {hasActions && (
                            <div className="sue-not-found-actions">
                                <PageAction
                                    action={
                                        content.primaryAction
                                    }
                                />

                                <PageAction
                                    action={
                                        content.secondaryAction
                                    }
                                    secondary
                                />

                                {content.showBackButton &&
                                    !content.primaryAction &&
                                    !content.secondaryAction && (
                                        <PageAction
                                            action={
                                                RECOVERY_HERO.primaryAction
                                            }
                                        />
                                    )}
                            </div>
                        )}
                    </div>
                    <NotFoundIllustration
                        errorCode={content.errorCode}
                        showErrorCode={
                            content.showErrorCode
                        }
                        showIllustration={
                            content.showIllustration
                        }
                    />
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   SEARCH
   ========================================================= */

function NotFoundSearch({ content }) {
    const navigate = useNavigate()

    const inputId = useId()

    const errorId = `${inputId}-error`

    const [query, setQuery] = useState('')

    const [error, setError] = useState('')

    function handleSubmit(event) {
        event.preventDefault()

        const searchQuery = query
            .trim()
            .slice(0, content.maxLength)

        if (!searchQuery) {
            setError(
                content.validationMessage
            )

            return
        }

        const url = new URL(
            content.path,
            'https://sue.invalid'
        )

        url.searchParams.set(
            content.queryParameter,
            searchQuery
        )

        navigate(
            url.pathname +
            url.search +
            url.hash
        )
    }

    return (
        <section className="sue-not-found-search-section">
            <div className="sue-not-found-container">
                <div className="sue-not-found-search-panel">
                    <div className="sue-not-found-search-heading">
                        <div className="sue-not-found-search-icon">
                            <Search
                                size={24}
                                strokeWidth={1.6}
                                aria-hidden="true"
                            />
                        </div>

                        <h2>{content.title}</h2>

                        {content.description && (
                            <p>{content.description}</p>
                        )}
                    </div>

                    <form
                        className="sue-not-found-search-form"
                        role="search"
                        aria-label={
                            content.accessibleLabel
                        }
                        onSubmit={handleSubmit}
                        noValidate
                    >
                        <div className="sue-not-found-search-input-wrapper">
                            <Search
                                size={20}
                                aria-hidden="true"
                            />

                            <label
                                htmlFor={inputId}
                                className="sue-not-found-sr-only"
                            >
                                {content.accessibleLabel}
                            </label>

                            <input
                                id={inputId}
                                type="search"
                                name={
                                    content.queryParameter
                                }
                                value={query}
                                maxLength={
                                    content.maxLength
                                }
                                placeholder={
                                    content.placeholder
                                }
                                aria-invalid={
                                    Boolean(error)
                                }
                                aria-describedby={
                                    error
                                        ? errorId
                                        : undefined
                                }
                                onChange={(event) => {
                                    setQuery(
                                        event.target.value
                                    )

                                    if (error) {
                                        setError('')
                                    }
                                }}
                            />
                        </div>

                        <button
                            type="submit"
                            className="sue-not-found-button sue-not-found-button-primary"
                        >
                            {content.buttonLabel}

                            <ArrowRight
                                size={18}
                                aria-hidden="true"
                            />
                        </button>
                    </form>

                    {error && (
                        <p
                            id={errorId}
                            className="sue-not-found-search-error"
                            role="alert"
                        >
                            {error}
                        </p>
                    )}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   DESTINATION CARD
   ========================================================= */

function DestinationCard({ item }) {
    return (
        <Link
            to={item.href}
            className="sue-not-found-destination-card"
        >
            <div className="sue-not-found-destination-icon">
                <PageIcon
                    name={item.icon}
                    size={29}
                    strokeWidth={1.5}
                />
            </div>

            <h3>{item.title}</h3>

            {item.description && (
                <p>{item.description}</p>
            )}

            <span className="sue-not-found-destination-action">
                {item.actionLabel}

                <ArrowRight
                    size={17}
                    aria-hidden="true"
                />
            </span>
        </Link>
    )
}

/* =========================================================
   NAVIGATION SECTION
   ========================================================= */

function NotFoundNavigation({ content }) {
    return (
        <section className="sue-not-found-navigation-section">
            <div className="sue-not-found-container">
                <div className="sue-not-found-section-heading">
                    {content.eyebrow && (
                        <span className="sue-not-found-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    <h2>{content.title}</h2>

                    {content.description && (
                        <p>{content.description}</p>
                    )}
                </div>

                <div className="sue-not-found-destinations">
                    {content.items.map((item) => (
                        <DestinationCard
                            key={item.id}
                            item={item}
                        />
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   SUPPORT SECTION
   ========================================================= */

function NotFoundSupport({ content }) {
    return (
        <section className="sue-not-found-support">
            <div className="sue-not-found-container">
                <div className="sue-not-found-support-inner">
                    <div className="sue-not-found-support-icon">
                        <PageIcon
                            name={content.icon}
                            size={35}
                            strokeWidth={1.4}
                        />
                    </div>

                    <div className="sue-not-found-support-content">
                        <h2>{content.title}</h2>

                        {content.description && (
                            <p>{content.description}</p>
                        )}
                    </div>

                    {(content.action ||
                        content.secondaryAction) && (
                            <div className="sue-not-found-support-actions">
                                <PageAction
                                    action={
                                        content.action
                                    }
                                    secondary
                                />

                                <PageAction
                                    action={
                                        content.secondaryAction
                                    }
                                    secondary
                                />
                            </div>
                        )}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   DEVELOPMENT STATUS
   ========================================================= */

function DevelopmentStatus({ page }) {
    if (!DEVELOPMENT_MODE) {
        return null
    }

    if (
        !page.isPreview &&
        !page.isMock &&
        !page.hasError &&
        !page.isRefreshing
    ) {
        return null
    }

    return (
        <div className="sue-not-found-container">
            <div
                className="sue-not-found-status"
                role="status"
            >
                <div>
                    {page.isRefreshing
                        ? 'Refreshing page content...'
                        : page.hasError
                            ? 'Dynamic content is unavailable. Recovery navigation remains accessible.'
                            : 'Development content preview.'}
                </div>

                {page.hasError &&
                    page.enabled &&
                    !page.isUsingProvidedContent && (
                        <button
                            type="button"
                            className="sue-not-found-retry"
                            onClick={page.retry}
                            disabled={page.isFetching}
                        >
                            <RefreshCw
                                size={15}
                                aria-hidden="true"
                            />

                            Retry
                        </button>
                    )}
            </div>
        </div>
    )
}

/* =========================================================
   SECTION RENDERER
   ========================================================= */

function renderSection(
    section,
    settings
) {
    const content = section.content

    const key =
        section.id ??
        section.normalizedKey

    switch (section.normalizedKey) {
        case 'hero':
            return (
                <NotFoundHero
                    key={key}
                    content={normalizeHero(
                        content,
                        settings
                    )}
                />
            )

        case 'search': {
            if (
                isDisabled(settings.showSearch)
            ) {
                return null
            }

            const search =
                normalizeSearch(content)

            return search
                ? (
                    <NotFoundSearch
                        key={key}
                        content={search}
                    />
                )
                : null
        }

        case 'quicklinks':
        case 'navigation': {
            if (
                isDisabled(
                    settings.showQuickLinks
                ) ||
                isDisabled(
                    settings.showNavigation
                )
            ) {
                return null
            }

            const navigation =
                normalizeNavigation(content)

            return navigation
                ? (
                    <NotFoundNavigation
                        key={key}
                        content={navigation}
                    />
                )
                : null
        }

        case 'support': {
            if (
                isDisabled(settings.showSupport)
            ) {
                return null
            }

            const support =
                normalizeSupport(content)

            return support
                ? (
                    <NotFoundSupport
                        key={key}
                        content={support}
                    />
                )
                : null
        }

        default:
            return null
    }
}

/* =========================================================
   MAIN NOT FOUND PAGE
   ========================================================= */

export default function NotFoundPage({
    content: providedContent,
    enabled = true,
} = {}) {
    const page = usePageContent(
        'not-found',
        {
            enabled,

            content: providedContent,

            fallbackContent:
                FALLBACK_CONTENT,

            allowFallback:
                PREVIEW_ENABLED,

            allowPreview:
                PREVIEW_ENABLED,

            includeDisabled: false,

            applySeo: false,

            refreshOnReconnect: true,

            refreshOnFocus: false,

            keepPreviousContent: true,
        }
    )

    const settings = isObject(
        page.settings
    )
        ? page.settings
        : {}

    const sections = getPageSections(
        page.visibleSections
    )

    const hasHero = sections.some(
        (section) =>
            section.normalizedKey === 'hero'
    )

    /*
     * A 404 page must never be indexed, regardless
     * of the SEO configuration supplied by the API.
     */

    usePageSeo(
        {
            ...page.seo,

            title:
                page.seo?.title ||
                'Page Not Found | SUE',

            description:
                page.seo?.description ||
                'The requested page could not be found.',

            canonicalPath: '',

            robots: {
                index: false,
                follow:
                    page.seo?.robots?.follow !== false,
            },
        },
        {
            enabled: true,
            noIndex: true,
        }
    )

    return (
        <div className="sue-not-found-page sue-v2-recovery">
            <DevelopmentStatus page={page} />

            {!hasHero && (
                <NotFoundHero
                    content={normalizeHero(
                        RECOVERY_HERO,
                        {}
                    )}
                />
            )}

            {sections.map((section) =>
                renderSection(
                    section,
                    settings
                )
            )}

            <div className="sue-not-found-recovery">
                <Link to="/">
                    <House
                        size={16}
                        aria-hidden="true"
                    />

                    Return to Homepage
                </Link>
            </div>
        </div>
    )
}