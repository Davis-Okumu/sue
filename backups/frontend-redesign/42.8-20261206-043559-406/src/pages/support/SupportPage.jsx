import {
    seoConfig,
} from '../../config/env.js'

import {
    useId,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    ChevronRight,
    ChevronLeft,
    ChevronDown,
    Search,
    X,
    BookOpen,
    ShoppingBag,
    Package,
    Truck,
    RotateCcw,
    CreditCard,
    UserRound,
    HeartHandshake,
    CircleHelp,
    Headphones,
    Mail,
    ShieldCheck,
    FileText,
    MessageCircle,
    SearchX,
    RefreshCw,
    AlertCircle,
    LoaderCircle,
    Star,
    TrendingUp,
} from 'lucide-react'

import {
    useSupportCentre,
} from '../../hooks/useSupport.js'

import {
    usePageSeo,
} from '../../hooks/usePageContent.js'

import './SupportPage.css'
import '../information/EditorialInformation.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const SEARCH_MAX_LENGTH = 150

const DEFAULT_SECTION_ORDER = [
    'hero',
    'quickLinks',
    'categories',
    'featuredArticles',
    'popularArticles',
    'articles',
    'contact',
]

/* =========================================================
   NORMALIZATION HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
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

    const status = String(
        value.status ?? ''
    ).toLowerCase()

    return (
        !isDisabled(value.enabled) &&
        !isDisabled(value.visible) &&
        !isDisabled(value.published) &&
        (
            !status ||
            status === 'active' ||
            status === 'published'
        )
    )
}

function text(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim() || fallback
        : fallback
}

function normalizePath(value) {
    const path = text(value)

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
            url.origin !== 'https://sue.invalid' ||
            url.pathname.startsWith('//')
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

function normalizeAction(value) {
    if (!isVisible(value)) {
        return null
    }

    const label = text(
        value.label ?? value.title
    )

    const href = normalizePath(
        value.href ??
        value.path ??
        value.url
    )

    return label && href
        ? { label, href }
        : null
}

function normalizeItems(value) {
    if (!Array.isArray(value)) {
        return []
    }

    const seen = new Set()

    return value
        .filter(isVisible)
        .filter((item) => {
            if (!item.id || seen.has(item.id)) {
                return false
            }

            seen.add(item.id)

            return true
        })
        .sort(
            (first, second) =>
                Number(first.sortOrder ?? 0) -
                Number(second.sortOrder ?? 0)
        )
}

function normalizeQuickLinks(value) {
    const items = Array.isArray(value)
        ? value
        : isVisible(value)
            ? value.items ?? value.links
            : []

    return normalizeItems(items)
        .map((item) => ({
            ...item,

            title: text(
                item.title ?? item.label
            ),

            href: isObject(item.action)
                ? normalizeAction(item.action)?.href
                : normalizePath(
                    item.href ??
                    item.path ??
                    item.url
                ),
        }))
        .filter(
            (item) =>
                item.title &&
                item.href
        )
}

function normalizeChannels(value) {
    return normalizeItems(value)
        .map((channel) => ({
            ...channel,

            title: text(channel.title),

            action: normalizeAction(
                channel.action
            ),
        }))
        .filter(
            (channel) =>
                channel.title &&
                channel.action
        )
}

function normalizeSectionKey(value) {
    return String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/[-_\s]+/g, '')
}

function getSectionOrder(content, settings) {
    const requestedOrder =
        settings.sectionOrder ??
        content?.sectionOrder

    const order = Array.isArray(requestedOrder)
        ? requestedOrder
        : DEFAULT_SECTION_ORDER

    const allowed = new Map(
        DEFAULT_SECTION_ORDER.map(
            (key) => [
                normalizeSectionKey(key),
                key,
            ]
        )
    )

    const result = []

    for (const item of [
        ...order,
        ...DEFAULT_SECTION_ORDER,
    ]) {
        const key = allowed.get(
            normalizeSectionKey(item)
        )

        if (key && !result.includes(key)) {
            result.push(key)
        }
    }

    return result
}

function getArticleKey(article) {
    return JSON.stringify([
        article.categoryId ?? '',
        article.id,
    ])
}

function groupArticles(articles, categories) {
    const groups = new Map()

    const categoryMap = new Map(
        categories.map(
            (category) => [
                category.id,
                category,
            ]
        )
    )

    for (const article of articles) {
        const categoryId =
            article.categoryId

        const category =
            categoryMap.get(categoryId)

        if (!category) {
            continue
        }

        if (!groups.has(categoryId)) {
            groups.set(categoryId, {
                ...category,
                articles: [],
            })
        }

        groups
            .get(categoryId)
            .articles
            .push(article)
    }

    return Array.from(groups.values())
}

/* =========================================================
   ICONS
   ========================================================= */

function SupportIcon({
    name,
    size = 24,
}) {
    const props = {
        size,
        strokeWidth: 1.6,
        'aria-hidden': true,
    }

    switch (name) {
        case 'book':
        case 'books':
            return <BookOpen {...props} />

        case 'shopping':
        case 'orders':
            return <ShoppingBag {...props} />

        case 'package':
            return <Package {...props} />

        case 'delivery':
            return <Truck {...props} />

        case 'return':
        case 'returns':
            return <RotateCcw {...props} />

        case 'payment':
        case 'payments':
            return <CreditCard {...props} />

        case 'account':
            return <UserRound {...props} />

        case 'wellness':
            return <HeartHandshake {...props} />

        case 'support':
            return <Headphones {...props} />

        case 'mail':
        case 'contact':
            return <Mail {...props} />

        case 'privacy':
            return <ShieldCheck {...props} />

        case 'file':
            return <FileText {...props} />

        case 'message':
            return <MessageCircle {...props} />

        case 'featured':
            return <Star {...props} />

        case 'popular':
            return <TrendingUp {...props} />

        default:
            return <CircleHelp {...props} />
    }
}

/* =========================================================
   SHARED COMPONENTS
   ========================================================= */

function SupportAction({
    action,
    secondary = false,
}) {
    const normalized =
        normalizeAction(action)

    if (!normalized) {
        return null
    }

    return (
        <Link
            to={normalized.href}
            className={[
                'sue-support-button',
                secondary
                    ? 'sue-support-button-secondary'
                    : 'sue-support-button-primary',
            ].join(' ')}
        >
            <span>{normalized.label}</span>

            <ArrowRight
                size={17}
                aria-hidden="true"
            />
        </Link>
    )
}

function SupportHeading({
    eyebrow,
    title,
    description,
}) {
    return (
        <div className="sue-support-section-heading">
            {eyebrow && (
                <span className="sue-support-eyebrow">
                    {eyebrow}
                </span>
            )}

            {title && <h2>{title}</h2>}

            {description && (
                <p>{description}</p>
            )}
        </div>
    )
}

function SupportBreadcrumb() {
    return (
        <nav
            className="sue-support-breadcrumb"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                Support Centre
            </span>
        </nav>
    )
}

/* =========================================================
   STATUS COMPONENT
   ========================================================= */

function SupportStatus({
    title,
    description,
    loading = false,
    onRetry,
}) {
    return (
        <div className="sue-support-container">
            <div
                className="sue-support-state"
                role={loading ? 'status' : 'alert'}
            >
                <div className="sue-support-state-icon">
                    {loading ? (
                        <LoaderCircle
                            size={32}
                            className="sue-support-spinner"
                            aria-hidden="true"
                        />
                    ) : (
                        <AlertCircle
                            size={32}
                            aria-hidden="true"
                        />
                    )}
                </div>

                <h2>{title}</h2>

                {description && (
                    <p>{description}</p>
                )}

                {onRetry && (
                    <button
                        type="button"
                        className="sue-support-button sue-support-button-primary"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={17}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}
            </div>
        </div>
    )
}

/* =========================================================
   HERO AND SEARCH
   ========================================================= */

function SupportHero({
    content,
    showSearch,
    query,
    onQueryChange,
    onSearch,
    onClear,
}) {
    return (
        <section className="sue-support-hero">
            <div className="sue-support-container">
                <div className="sue-support-hero-inner sue-v2-info-photo-hero">
                    <div className="sue-v2-info-hero-copy">
                    <div className="sue-support-hero-icon">
                        <Headphones
                            size={38}
                            strokeWidth={1.4}
                            aria-hidden="true"
                        />
                    </div>

                    {content.eyebrow && (
                        <span className="sue-support-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    <h1>
                        {text(
                            content.title,
                            'Support Centre'
                        )}
                    </h1>

                    {content.description && (
                        <p>{content.description}</p>
                    )}

                    {showSearch && (
                        <form
                            role="search"
                            aria-label="Search support articles"
                            className="sue-support-search"
                            onSubmit={(event) => {
                                event.preventDefault()
                                onSearch()
                            }}
                        >
                            <div className="sue-support-search-input">
                                <Search
                                    size={22}
                                    aria-hidden="true"
                                />

                                <input
                                    type="search"
                                    name="support-search"
                                    value={query}
                                    maxLength={
                                        SEARCH_MAX_LENGTH
                                    }
                                    aria-label="Search help topics"
                                    placeholder={text(
                                        content.searchPlaceholder,
                                        'Search help topics...'
                                    )}
                                    onChange={(event) =>
                                        onQueryChange(
                                            event.target.value
                                        )
                                    }
                                />

                                {query && (
                                    <button
                                        type="button"
                                        className="sue-support-clear-search"
                                        aria-label="Clear search"
                                        onClick={onClear}
                                    >
                                        <X size={18} />
                                    </button>
                                )}
                            </div>

                            <button
                                type="submit"
                                className="sue-support-button sue-support-button-primary"
                            >
                                {text(
                                    content.searchButtonLabel,
                                    'Search'
                                )}
                            </button>
                        </form>
                    )}
                    </div>
                    <div className="sue-v2-info-contact-photo" aria-hidden="true" />
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   QUICK LINKS
   ========================================================= */

function SupportQuickLinks({
    links,
    presentation = {},
}) {
    if (!links.length) {
        return null
    }

    return (
        <section className="sue-support-quick-links">
            <div className="sue-support-container">
                <SupportHeading
                    eyebrow={text(
                        presentation.eyebrow,
                        'QUICK ACCESS'
                    )}
                    title={text(
                        presentation.title,
                        'Helpful shortcuts'
                    )}
                    description={text(
                        presentation.description,
                        'Go directly to frequently used customer services.'
                    )}
                />

                <div className="sue-support-quick-grid">
                    {links.map((link) => (
                        <Link
                            key={link.id}
                            to={link.href}
                            className="sue-support-quick-card"
                        >
                            <div className="sue-support-quick-icon">
                                <SupportIcon
                                    name={link.icon}
                                />
                            </div>

                            <div className="sue-support-quick-content">
                                <h3>{link.title}</h3>

                                {link.description && (
                                    <p>{link.description}</p>
                                )}
                            </div>

                            <ChevronRight
                                size={18}
                                aria-hidden="true"
                            />
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CATEGORY CARD
   ========================================================= */

function SupportCategoryCard({
    category,
    selected,
    showArticleCount,
    onSelect,
}) {
    const articleCount =
        Number.isInteger(category.articleCount)
            ? Math.max(
                0,
                category.articleCount
            )
            : category.articles?.length ?? 0

    return (
        <button
            type="button"
            className={[
                'sue-support-category-card',
                selected ? 'is-selected' : '',
            ].filter(Boolean).join(' ')}
            aria-pressed={selected}
            aria-controls="support-article-results"
            onClick={() =>
                onSelect(category.id)
            }
        >
            <div className="sue-support-category-icon">
                <SupportIcon
                    name={category.icon}
                    size={27}
                />
            </div>

            <div className="sue-support-category-content">
                <h3>{category.title}</h3>

                {category.description && (
                    <p>{category.description}</p>
                )}
            </div>

            <div className="sue-support-category-footer">
                <span>
                    {showArticleCount
                        ? `${articleCount} ${articleCount === 1
                            ? 'article'
                            : 'articles'
                        }`
                        : 'View topics'}
                </span>

                <ArrowRight
                    size={17}
                    aria-hidden="true"
                />
            </div>
        </button>
    )
}

function SupportCategories({
    categories,
    selectedCategory,
    showArticleCount,
    onSelect,
    presentation = {},
}) {
    if (!categories.length) {
        return null
    }

    return (
        <section className="sue-support-categories">
            <div className="sue-support-container">
                <SupportHeading
                    eyebrow={text(
                        presentation.eyebrow,
                        'HELP TOPICS'
                    )}
                    title={text(
                        presentation.title,
                        'Browse by category'
                    )}
                    description={text(
                        presentation.description,
                        'Choose a topic to find relevant information and answers.'
                    )}
                />

                <div className="sue-support-category-grid">
                    {categories.map((category) => (
                        <SupportCategoryCard
                            key={category.id}
                            category={category}
                            selected={
                                selectedCategory ===
                                category.id
                            }
                            showArticleCount={
                                showArticleCount
                            }
                            onSelect={onSelect}
                        />
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   ARTICLE ACCORDION
   ========================================================= */

function SupportArticle({
    article,
    expanded,
    onToggle,
}) {
    const id = useId()

    const buttonId = `${id}-question`

    const panelId = `${id}-answer`

    const paragraphs = Array.isArray(
        article.paragraphs
    )
        ? article.paragraphs
            .filter(
                (paragraph) =>
                    typeof paragraph === 'string'
            )
            .map((paragraph) => paragraph.trim())
            .filter(Boolean)
        : []

    const action = normalizeAction(
        article.action
    )

    return (
        <div
            className={[
                'sue-support-article',
                expanded ? 'is-expanded' : '',
            ].filter(Boolean).join(' ')}
        >
            <h3>
                <button
                    id={buttonId}
                    type="button"
                    className="sue-support-article-question"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() =>
                        onToggle(
                            getArticleKey(article)
                        )
                    }
                >
                    <CircleHelp
                        size={20}
                        aria-hidden="true"
                    />

                    <span>{article.title}</span>

                    <ChevronDown
                        size={19}
                        className="sue-support-article-chevron"
                        aria-hidden="true"
                    />
                </button>
            </h3>

            <div
                id={panelId}
                aria-labelledby={buttonId}
                hidden={!expanded}
                className="sue-support-article-answer"
            >
                {paragraphs.length > 0
                    ? paragraphs.map(
                        (paragraph, index) => (
                            <p key={index}>
                                {paragraph}
                            </p>
                        )
                    )
                    : (
                        <p>{article.answer}</p>
                    )}

                {action && (
                    <Link
                        to={action.href}
                        className="sue-support-article-link"
                    >
                        {action.label}

                        <ArrowRight
                            size={15}
                            aria-hidden="true"
                        />
                    </Link>
                )}
            </div>
        </div>
    )
}

/* =========================================================
   FEATURED AND POPULAR ARTICLES
   ========================================================= */

function HighlightedArticles({
    articles,
    title,
    eyebrow,
    description,
    icon,
    onSelect,
    limit = 6,
}) {
    if (!articles.length) {
        return null
    }

    return (
        <section className="sue-support-highlighted">
            <div className="sue-support-container">
                <SupportHeading
                    eyebrow={eyebrow}
                    title={title}
                    description={description}
                />

                <div className="sue-support-highlight-grid">
                    {articles
                        .slice(0, limit)
                        .map((article) => (
                            <button
                                key={getArticleKey(article)}
                                type="button"
                                className="sue-support-highlight-card"
                                onClick={() =>
                                    onSelect(article)
                                }
                            >
                                <div className="sue-support-highlight-icon">
                                    <SupportIcon
                                        name={icon}
                                        size={22}
                                    />
                                </div>

                                <div className="sue-support-highlight-content">
                                    <h3>{article.title}</h3>

                                    {article.excerpt && (
                                        <p>
                                            {article.excerpt}
                                        </p>
                                    )}
                                </div>

                                <ChevronRight
                                    size={18}
                                    aria-hidden="true"
                                />
                            </button>
                        ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CATEGORY SIDEBAR
   ========================================================= */

function SupportSidebar({
    categories,
    selectedCategory,
    showArticleCount,
    onSelect,
}) {
    return (
        <aside className="sue-support-sidebar">
            <details open className="sue-v2-info-index">
                <summary>Help Categories</summary>

            <nav
                className="sue-support-filter-list"
                aria-label="Filter help articles"
            >
                <button
                    type="button"
                    aria-pressed={
                        !selectedCategory
                    }
                    className={
                        !selectedCategory
                            ? 'is-active'
                            : ''
                    }
                    onClick={() => onSelect('')}
                >
                    <CircleHelp
                        size={18}
                        aria-hidden="true"
                    />

                    <span>All Topics</span>
                </button>

                {categories.map((category) => (
                    <button
                        key={category.id}
                        type="button"
                        aria-pressed={
                            selectedCategory ===
                            category.id
                        }
                        className={
                            selectedCategory ===
                                category.id
                                ? 'is-active'
                                : ''
                        }
                        onClick={() =>
                            onSelect(category.id)
                        }
                    >
                        <SupportIcon
                            name={category.icon}
                            size={18}
                        />

                        <span>{category.title}</span>

                        {showArticleCount &&
                            Number.isInteger(
                                category.articleCount
                            ) && (
                                <span className="sue-support-sidebar-count">
                                    {category.articleCount}
                                </span>
                            )}
                    </button>
                ))}
            </nav>
            </details>
        </aside>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function SupportEmpty({
    query,
    hasFilters,
    onReset,
}) {
    return (
        <div className="sue-support-empty">
            <div className="sue-support-empty-icon">
                <SearchX
                    size={35}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <h3>
                {query
                    ? 'No matching articles'
                    : 'No articles available'}
            </h3>

            <p>
                {query
                    ? `No help articles matched "${query}". Try another keyword or category.`
                    : 'There are currently no published articles for this selection.'}
            </p>

            {hasFilters && (
                <button
                    type="button"
                    className="sue-support-button sue-support-button-primary"
                    onClick={onReset}
                >
                    <RefreshCw
                        size={16}
                        aria-hidden="true"
                    />

                    Reset Filters
                </button>
            )}
        </div>
    )
}

/* =========================================================
   SEARCH PAGINATION
   ========================================================= */

function SupportPagination({
    pagination,
    disabled,
    onPrevious,
    onNext,
}) {
    if (!pagination) {
        return null
    }

    const page =
        pagination.page ?? 1

    const totalPages =
        pagination.totalPages

    const hasPrevious =
        pagination.hasPreviousPage === true

    const hasNext =
        pagination.hasNextPage === true

    if (!hasPrevious && !hasNext) {
        return null
    }

    return (
        <nav
            className="sue-support-pagination"
            aria-label="Support search result pages"
        >
            <button
                type="button"
                className="sue-support-button sue-support-button-secondary"
                disabled={
                    disabled ||
                    !hasPrevious
                }
                onClick={onPrevious}
            >
                <ChevronLeft
                    size={18}
                    aria-hidden="true"
                />

                Previous
            </button>

            <span aria-live="polite">
                Page {page}

                {Number.isInteger(totalPages) &&
                    totalPages > 0
                    ? ` of ${totalPages}`
                    : ''}
            </span>

            <button
                type="button"
                className="sue-support-button sue-support-button-secondary"
                disabled={
                    disabled ||
                    !hasNext
                }
                onClick={onNext}
            >
                Next

                <ChevronRight
                    size={18}
                    aria-hidden="true"
                />
            </button>
        </nav>
    )
}

/* =========================================================
   ARTICLE RESULTS
   ========================================================= */

function SupportArticles({
    categories,
    groups,
    selectedCategory,
    query,
    isSearchMode,
    isSearching,
    searchError,
    searchErrorMessage,
    pagination,
    expandedArticles,
    showCategories,
    showArticleCount,
    onSelectCategory,
    onToggleArticle,
    onReset,
    onRetrySearch,
    onPreviousPage,
    onNextPage,
    presentation = {},
}) {
    const loadedCount = groups.reduce(
        (total, category) =>
            total + category.articles.length,
        0
    )

    const totalCount =
        isSearchMode &&
            Number.isInteger(
                pagination?.totalItems
            )
            ? pagination.totalItems
            : loadedCount

    const hasFilters = Boolean(
        selectedCategory || query
    )

    return (
        <section
            id="support-article-results"
            className="sue-support-articles-section"
            aria-busy={isSearching}
        >
            <div className="sue-support-container">
                <SupportHeading
                    eyebrow={text(
                        presentation.eyebrow,
                        'KNOWLEDGE BASE'
                    )}
                    title={
                        isSearchMode
                            ? 'Search results'
                            : text(
                                presentation.title,
                                'Questions and answers'
                            )
                    }
                    description={text(
                        presentation.description,
                        'Find helpful information about SUE and its services.'
                    )}
                />

                <div
                    className={[
                        'sue-support-articles-layout',
                        !showCategories
                            ? 'is-full-width'
                            : '',
                    ].filter(Boolean).join(' ')}
                >
                    {showCategories && (
                        <SupportSidebar
                            categories={categories}
                            selectedCategory={
                                selectedCategory
                            }
                            showArticleCount={
                                showArticleCount
                            }
                            onSelect={
                                onSelectCategory
                            }
                        />
                    )}

                    <div className="sue-support-results">
                        <div
                            className="sue-support-results-toolbar"
                            aria-live="polite"
                        >
                            <span>
                                {isSearching
                                    ? 'Searching articles...'
                                    : searchError && isSearchMode
                                        ? 'Search unavailable'
                                        : showArticleCount
                                            ? `${totalCount} ${totalCount === 1
                                                ? 'article'
                                                : 'articles'
                                            } ${isSearchMode
                                                ? 'found'
                                                : 'loaded'
                                            }`
                                            : 'Help articles'}
                            </span>

                            {hasFilters && (
                                <button
                                    type="button"
                                    onClick={onReset}
                                >
                                    <X size={15} />

                                    Clear Filters
                                </button>
                            )}
                        </div>

                        {isSearchMode && query && (
                            <div className="sue-support-query-label">
                                Search results for:{' '}
                                <strong>{query}</strong>
                            </div>
                        )}

                        {isSearching ? (
                            <div
                                className="sue-support-inline-state"
                                role="status"
                            >
                                <LoaderCircle
                                    size={27}
                                    className="sue-support-spinner"
                                    aria-hidden="true"
                                />

                                <p>
                                    Finding relevant help articles...
                                </p>
                            </div>
                        ) : isSearchMode && searchError ? (
                            <div
                                className="sue-support-inline-state"
                                role="alert"
                            >
                                <AlertCircle
                                    size={27}
                                    aria-hidden="true"
                                />

                                <h3>Search unavailable</h3>

                                <p>
                                    {searchErrorMessage ||
                                        'Unable to load search results.'}
                                </p>

                                <button
                                    type="button"
                                    className="sue-support-button sue-support-button-secondary"
                                    onClick={onRetrySearch}
                                >
                                    <RefreshCw size={16} />

                                    Retry Search
                                </button>
                            </div>
                        ) : !loadedCount ? (
                            <SupportEmpty
                                query={query}
                                hasFilters={hasFilters}
                                onReset={onReset}
                            />
                        ) : (
                            groups.map((category) => (
                                <div
                                    key={category.id}
                                    className="sue-support-article-group"
                                >
                                    <div className="sue-support-article-group-heading">
                                        <SupportIcon
                                            name={category.icon}
                                            size={22}
                                        />

                                        <h2>
                                            {category.title}
                                        </h2>
                                    </div>

                                    <div className="sue-support-article-list">
                                        {category.articles.map(
                                            (article) => (
                                                <SupportArticle
                                                    key={getArticleKey(
                                                        article
                                                    )}
                                                    article={article}
                                                    expanded={
                                                        expandedArticles.includes(
                                                            getArticleKey(
                                                                article
                                                            )
                                                        )
                                                    }
                                                    onToggle={
                                                        onToggleArticle
                                                    }
                                                />
                                            )
                                        )}
                                    </div>
                                </div>
                            ))
                        )}

                        {isSearchMode &&
                            !searchError && (
                                <SupportPagination
                                    pagination={pagination}
                                    disabled={isSearching}
                                    onPrevious={
                                        onPreviousPage
                                    }
                                    onNext={onNextPage}
                                />
                            )}
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CONTACT CHANNELS
   ========================================================= */

function SupportContactCard({ channel }) {
    return (
        <div className="sue-support-contact-card">
            <div className="sue-support-contact-icon">
                <SupportIcon
                    name={channel.icon}
                    size={30}
                />
            </div>

            <h3>{channel.title}</h3>

            {channel.description && (
                <p>{channel.description}</p>
            )}

            <SupportAction
                action={channel.action}
                secondary
            />
        </div>
    )
}

function SupportContact({
    content,
    channels,
}) {
    if (
        !isVisible(content) ||
        !channels.length
    ) {
        return null
    }

    return (
        <section className="sue-support-contact">
            <div className="sue-support-container">
                <SupportHeading
                    eyebrow={content.eyebrow}
                    title={text(
                        content.title,
                        'Still need assistance?'
                    )}
                    description={
                        content.description
                    }
                />

                <div className="sue-support-contact-grid">
                    {channels.map((channel) => (
                        <SupportContactCard
                            key={channel.id}
                            channel={channel}
                        />
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   MAIN SUPPORT PAGE
   ========================================================= */

export default function SupportPage({
    enabled = true,
} = {}) {
    const support = useSupportCentre({
        enabled,

        searchDelay: 350,

        refreshOnReconnect: true,
    })

    const [query, setQuery] =
        useState('')

    const [
        expandedArticles,
        setExpandedArticles,
    ] = useState([])

    const content =
        support.content ?? {}

    const settings =
        support.settings ?? {}

    const configuration =
        support.configuration ?? {}

    const isAvailable =
        enabled &&
        support.enabled &&
        support.available &&
        !isDisabled(configuration.enabled) &&
        !isDisabled(content.enabled) &&
        !isDisabled(content.visible)

    const canDisplay =
        isAvailable &&
        Boolean(support.content) &&
        !support.hasError

    const showKnowledgeBase =
        canDisplay &&
        support.knowledgeBaseEnabled &&
        !isDisabled(settings.showArticles)

    const showCategories =
        showKnowledgeBase &&
        support.showCategories

    const showSearch =
        showKnowledgeBase &&
        support.showSearch

    const showArticleCount =
        !isDisabled(
            settings.showArticleCount
        )

    const isSearchMode =
        showSearch &&
        support.isSearchMode

    const selectedCategory =
        showCategories
            ? support.selectedCategory
            : ''

    const categories =
        normalizeItems(
            support.categories
        )

    const quickLinks =
        normalizeQuickLinks(
            support.quickLinks
        )

    const channels =
        normalizeChannels(
            support.channels
        ).filter(
            (channel) =>
                support.faqEnabled ||
                channel.action.href !== '/faq'
        )

    const browseGroups =
        selectedCategory
            ? categories.filter(
                (category) =>
                    category.id ===
                    selectedCategory
            )
            : categories

    const groups =
        isSearchMode
            ? groupArticles(
                support.searchResults,
                categories
            )
            : browseGroups.filter(
                (category) =>
                    category.articles?.length
            )

    const featuredArticles =
        support.featuredArticles

    const featuredKeys = new Set(
        featuredArticles.map(
            getArticleKey
        )
    )

    const popularArticles =
        support.popularArticles.filter(
            (article) =>
                isDisabled(
                    settings.showFeaturedArticles
                ) ||
                !featuredKeys.has(
                    getArticleKey(article)
                )
        )

    const sectionOrder =
        getSectionOrder(
            content,
            settings
        )

    usePageSeo(
        {
            ...content.seo,

            title: text(
                content.seo?.title,
                'Support Centre'
            ),

            description: text(
                content.seo?.description,
                'Explore help articles and customer support information from SUE.'
            ),
        },
        {
            enabled: true,

            noIndex:
                !canDisplay ||
                support.isMock ||
                support.isPreview ||
                !seoConfig.indexingEnabled,
        }
    )

    /* =====================================================
       EVENT HANDLERS
       ===================================================== */

    function scrollToArticles() {
        const element =
            document.getElementById(
                'support-article-results'
            )

        if (!element) {
            return
        }

        const reduceMotion =
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches

        element.scrollIntoView({
            behavior: reduceMotion
                ? 'auto'
                : 'smooth',

            block: 'start',
        })
    }

    function handleQueryChange(value) {
        const nextValue = value.slice(
            0,
            SEARCH_MAX_LENGTH
        )

        /*
         * Preserve spaces in the input.
         * The shared hook normalizes its query.
         */

        setQuery(nextValue)

        support.setSearch(
            nextValue.trim()
        )

        setExpandedArticles([])
    }

    function handleSearch() {
        support.setSearch(
            query.trim()
        )

        setExpandedArticles([])

        scrollToArticles()
    }

    function handleClearSearch() {
        setQuery('')

        support.clearSearch()

        setExpandedArticles([])
    }

    function handleSelectCategory(categoryId) {
        support.setCategory(categoryId)

        setExpandedArticles([])

        scrollToArticles()
    }

    function handleReset() {
        setQuery('')

        support.clearFilters()

        setExpandedArticles([])
    }

    function handleToggleArticle(articleKey) {
        setExpandedArticles((previous) => {
            const allowMultiple =
                settings
                    .allowMultipleExpandedArticles === true

            const active = allowMultiple
                ? previous
                : previous.slice(-1)

            if (active.includes(articleKey)) {
                return active.filter(
                    (key) => key !== articleKey
                )
            }

            return allowMultiple
                ? [...active, articleKey]
                : [articleKey]
        })
    }

    function handleHighlightedArticle(article) {
        setQuery('')

        support.clearSearch()

        support.setCategory(
            article.categoryId
        )

        setExpandedArticles([
            getArticleKey(article),
        ])

        scrollToArticles()
    }

    function handlePreviousPage() {
        setExpandedArticles([])

        support.previousSearchPage()

        scrollToArticles()
    }

    function handleNextPage() {
        setExpandedArticles([])

        support.nextSearchPage()

        scrollToArticles()
    }

    /* =====================================================
       SECTION RENDERER
       ===================================================== */

    function renderSection(section) {
        switch (section) {
            case 'hero':
                return (
                    <SupportHero
                        key={section}
                        content={
                            isVisible(support.hero)
                                ? support.hero
                                : {}
                        }
                        showSearch={showSearch}
                        query={query}
                        onQueryChange={
                            handleQueryChange
                        }
                        onSearch={handleSearch}
                        onClear={handleClearSearch}
                    />
                )

            case 'quickLinks':
                return !isDisabled(
                    settings.showQuickLinks
                ) && (
                        <SupportQuickLinks
                            key={section}
                            links={quickLinks.filter(
                                (link) =>
                                    support.faqEnabled ||
                                    link.href !== '/faq'
                            )}
                            presentation={
                                content.quickLinksPresentation
                            }
                        />
                    )

            case 'categories':
                return showCategories && (
                    <SupportCategories
                        key={section}
                        categories={categories}
                        selectedCategory={
                            selectedCategory
                        }
                        showArticleCount={
                            showArticleCount
                        }
                        onSelect={
                            handleSelectCategory
                        }
                        presentation={
                            content.categoriesPresentation
                        }
                    />
                )

            case 'featuredArticles':
                return (
                    showKnowledgeBase &&
                    !isSearchMode &&
                    !selectedCategory &&
                    !isDisabled(
                        settings.showFeaturedArticles
                    ) && (
                        <HighlightedArticles
                            key={section}
                            articles={
                                featuredArticles
                            }
                            eyebrow="RECOMMENDED"
                            title="Featured help articles"
                            icon="featured"
                            onSelect={
                                handleHighlightedArticle
                            }
                        />
                    )
                )

            case 'popularArticles':
                return (
                    showKnowledgeBase &&
                    !isSearchMode &&
                    !selectedCategory &&
                    !isDisabled(
                        settings.showPopularArticles
                    ) && (
                        <HighlightedArticles
                            key={section}
                            articles={
                                popularArticles
                            }
                            eyebrow="FREQUENTLY VIEWED"
                            title="Popular help articles"
                            icon="popular"
                            onSelect={
                                handleHighlightedArticle
                            }
                        />
                    )
                )

            case 'articles':
                return showKnowledgeBase && (
                    <SupportArticles
                        key={section}
                        categories={categories}
                        groups={groups}
                        selectedCategory={
                            selectedCategory
                        }
                        query={
                            isSearchMode
                                ? support.search
                                : ''
                        }
                        isSearchMode={
                            isSearchMode
                        }
                        isSearching={
                            showSearch &&
                            support.isSearching
                        }
                        searchError={
                            support.searchError
                        }
                        searchErrorMessage={
                            support.searchErrorMessage
                        }
                        pagination={
                            support.searchPagination
                        }
                        expandedArticles={
                            settings
                                .allowMultipleExpandedArticles === true
                                ? expandedArticles
                                : expandedArticles.slice(-1)
                        }
                        showCategories={
                            showCategories
                        }
                        showArticleCount={
                            showArticleCount
                        }
                        onSelectCategory={
                            handleSelectCategory
                        }
                        onToggleArticle={
                            handleToggleArticle
                        }
                        onReset={handleReset}
                        onRetrySearch={
                            support.retrySearch
                        }
                        onPreviousPage={
                            handlePreviousPage
                        }
                        onNextPage={
                            handleNextPage
                        }
                        presentation={
                            content.articlesPresentation
                        }
                    />
                )

            case 'contact':
                return (
                    support.contactEnabled &&
                    !isDisabled(
                        settings.showContact
                    ) && (
                        <SupportContact
                            key={section}
                            content={
                                support.contact
                            }
                            channels={channels}
                        />
                    )
                )

            default:
                return null
        }
    }

    /* =====================================================
       INITIAL LOADING
       ===================================================== */

    if (
        support.isLoading &&
        !support.content
    ) {
        return (
            <div className="sue-support-page">
                <SupportStatus
                    title="Loading Support Centre"
                    description="Retrieving available help topics and support information."
                    loading
                />
            </div>
        )
    }

    /* =====================================================
       UNAVAILABLE OR ERROR
       ===================================================== */

    if (!canDisplay) {
        return (
            <div className="sue-support-page">
                <div className="sue-support-container">
                    <SupportBreadcrumb />
                </div>

                <SupportStatus
                    title="Support Centre unavailable"
                    description={
                        support.errorMessage ||
                        'Support information is currently unavailable.'
                    }
                    onRetry={
                        isAvailable &&
                            support.hasError
                            ? support.retry
                            : undefined
                    }
                />

                <div className="sue-support-recovery">
                    <Link to="/">
                        Return to Homepage
                    </Link>
                </div>
            </div>
        )
    }

    /* =====================================================
       PAGE RENDER
       ===================================================== */

    return (
        <div className="sue-support-page sue-v2-info sue-v2-support">
            {!isDisabled(
                settings.showBreadcrumb
            ) && (
                    <div className="sue-support-container">
                        <SupportBreadcrumb />
                    </div>
                )}

            {(support.isMock ||
                support.isPreview) && (
                    <div className="sue-support-container">
                        <div
                            className="sue-support-content-status"
                            role="status"
                        >
                            <AlertCircle
                                size={17}
                                aria-hidden="true"
                            />

                            <span>
                                Development preview.
                                Support information is illustrative
                                and may not represent active services.
                            </span>
                        </div>
                    </div>
                )}

            {support.isRefreshing && (
                <div className="sue-support-container">
                    <div
                        className="sue-support-content-status"
                        role="status"
                    >
                        <RefreshCw
                            size={17}
                            className="sue-support-spinner"
                            aria-hidden="true"
                        />

                        <span>
                            Updating support information...
                        </span>
                    </div>
                </div>
            )}

            {sectionOrder.map(renderSection)}
        </div>
    )
}