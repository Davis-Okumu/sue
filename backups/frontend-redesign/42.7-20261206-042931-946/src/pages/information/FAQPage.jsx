import {
    seoConfig,
} from '../../config/env.js'

/* =========================================================
   SUE — Books, Wellness & Growth
   Frequently Asked Questions
   File: src/pages/information/FAQPage.jsx
   ========================================================= */

import {
    useId,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    ChevronRight,
    ChevronDown,
    Search,
    X,
    BookOpen,
    ShoppingBag,
    Truck,
    RotateCcw,
    CreditCard,
    HeartHandshake,
    UserRound,
    CircleHelp,
    MessageCircle,
    Mail,
    ShieldCheck,
    AlertCircle,
    LoaderCircle,
    RefreshCw,
    Plus,
    Minus,
} from 'lucide-react'

import {
    useFAQ,
} from '../../hooks/useSupport.js'

import {
    usePageSeo,
} from '../../hooks/usePageContent.js'

import './FAQPage.css'
import './EditorialInformation.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const MAX_SEARCH_LENGTH = 150

const DEFAULT_SEO = {
    title: 'Frequently Asked Questions | SUE',

    description:
        'Explore frequently asked questions about SUE.',
}

/* =========================================================
   NORMALIZATION
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function text(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim() || fallback
        : fallback
}

function boolean(value, fallback = true) {
    if (
        value === false ||
        value === 0 ||
        value === '0' ||
        value === 'false'
    ) {
        return false
    }

    if (
        value === true ||
        value === 1 ||
        value === '1' ||
        value === 'true'
    ) {
        return true
    }

    return fallback
}

function isVisible(value) {
    return (
        isObject(value) &&
        boolean(value.enabled) &&
        boolean(value.visible) &&
        boolean(value.published)
    )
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
            url.origin !==
            'https://sue.invalid'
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

function normalizeAction(action) {
    if (!isVisible(action)) {
        return null
    }

    const label = text(action.label)

    const href = normalizePath(
        action.href ?? action.path
    )

    return label && href
        ? { label, href }
        : null
}

function normalizeParagraphs(value) {
    if (typeof value === 'string') {
        return value
            .split(/\n\s*\n/)
            .map((paragraph) => paragraph.trim())
            .filter(Boolean)
    }

    if (!Array.isArray(value)) {
        return []
    }

    return value
        .filter(
            (paragraph) =>
                typeof paragraph === 'string'
        )
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
}

/* =========================================================
   CONTENT SECTION RESOLUTION
   ========================================================= */

function getSection(source, key) {
    if (!isObject(source)) {
        return null
    }

    let section = null

    if (Array.isArray(source.sections)) {
        section = source.sections.find(
            (item) =>
                item?.key === key ||
                item?.id === key ||
                item?.slug === key ||
                item?.sectionKey === key
        )
    } else if (
        isObject(source.sections?.[key])
    ) {
        section = source.sections[key]
    }

    section = section ?? source[key]

    if (!isVisible(section)) {
        return null
    }

    const nested = isObject(section.content)
        ? section.content
        : {}

    if (!isVisible(nested)) {
        return null
    }

    return {
        ...section,
        ...nested,
    }
}

/* =========================================================
   PAGE PRESENTATION CONFIGURATION
   ========================================================= */

function getPresentation(content) {
    const source = isObject(content)
        ? content
        : {}

    const hero = getSection(
        source,
        'hero'
    )

    const support = getSection(
        source,
        'support'
    )

    const settings = isObject(source.settings)
        ? source.settings
        : {}

    return {
        hero: {
            enabled: Boolean(hero),

            eyebrow: text(hero?.eyebrow),

            title: text(
                hero?.title,
                'Frequently Asked Questions'
            ),

            description: text(
                hero?.description
            ),

            searchPlaceholder: text(
                hero?.searchPlaceholder,
                'Search questions...'
            ),
        },

        support: support
            ? {
                enabled: boolean(
                    settings.showSupport
                ),

                eyebrow: text(
                    support.eyebrow
                ),

                title: text(
                    support.title
                ),

                description: text(
                    support.description
                ),

                primaryAction: normalizeAction(
                    support.primaryAction
                ),

                secondaryAction: normalizeAction(
                    support.secondaryAction
                ),
            }
            : null,

        settings: {
            showSearch: boolean(
                settings.showSearch
            ),

            showCategories: boolean(
                settings.showCategories
            ),

            showCategoryCounts: boolean(
                settings.showCategoryCounts ??
                settings.showQuestionCount
            ),

            showQuestionCount: boolean(
                settings.showQuestionCount
            ),

            showExpandControls: boolean(
                settings.showExpandControls ??
                settings.allowExpandAll
            ),

            allowMultipleOpen: boolean(
                settings.allowMultipleOpen ??
                settings.allowMultipleExpandedQuestions,
                false
            ),

            groupByCategory: boolean(
                settings.groupByCategory
            ),
        },

        seo: isObject(source.seo)
            ? {
                ...DEFAULT_SEO,
                ...source.seo,
            }
            : DEFAULT_SEO,
    }
}

/* =========================================================
   CATEGORY ICONS

   Static component references avoid dynamically creating
   components during rendering.
   ========================================================= */

function FAQIcon({
    name,
    size = 21,
    className = '',
}) {
    const props = {
        size,
        strokeWidth: 1.7,
        className,
        'aria-hidden': true,
    }

    switch (name) {
        case 'book':
        case 'books':
            return <BookOpen {...props} />

        case 'shopping':
        case 'orders':
            return <ShoppingBag {...props} />

        case 'truck':
        case 'delivery':
            return <Truck {...props} />

        case 'return':
        case 'returns':
            return <RotateCcw {...props} />

        case 'payment':
        case 'payments':
            return <CreditCard {...props} />

        case 'heart':
        case 'wellness':
        case 'programs':
            return <HeartHandshake {...props} />

        case 'user':
        case 'account':
            return <UserRound {...props} />

        case 'privacy':
        case 'security':
            return <ShieldCheck {...props} />

        case 'message':
            return <MessageCircle {...props} />

        case 'email':
        case 'mail':
            return <Mail {...props} />

        default:
            return <CircleHelp {...props} />
    }
}

/* =========================================================
   ACTION LINK
   ========================================================= */

function FAQAction({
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
                'sue-faq-button',
                secondary
                    ? 'sue-faq-button-secondary'
                    : 'sue-faq-button-primary',
            ].join(' ')}
        >
            <span>
                {normalized.label}
            </span>

            <ArrowRight
                size={17}
                aria-hidden="true"
            />
        </Link>
    )
}

/* =========================================================
   BREADCRUMB
   ========================================================= */

function FAQBreadcrumb() {
    return (
        <nav
            className="sue-faq-breadcrumb"
            aria-label="Breadcrumb"
        >
            <Link to="/">
                Home
            </Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                Frequently Asked Questions
            </span>
        </nav>
    )
}

/* =========================================================
   SEARCH

   Keep the input value locally so typing spaces is not
   affected by the hook's search normalization.
   ========================================================= */

function FAQSearch({
    value,
    placeholder,
    isSearching,
    onChange,
}) {
    const inputId = useId()

    return (
        <div
            className="sue-faq-search"
            role="search"
        >
            <label
                htmlFor={inputId}
                className="sue-faq-sr-only"
            >
                Search frequently asked questions
            </label>

            {isSearching ? (
                <LoaderCircle
                    size={23}
                    className="sue-faq-spinner"
                    aria-hidden="true"
                />
            ) : (
                <Search
                    size={23}
                    strokeWidth={1.7}
                    aria-hidden="true"
                />
            )}

            <input
                id={inputId}
                type="search"
                value={value}
                placeholder={placeholder}
                maxLength={MAX_SEARCH_LENGTH}
                autoComplete="off"
                onChange={(event) => {
                    onChange(
                        event.target.value
                    )
                }}
            />

            {value && (
                <button
                    type="button"
                    className="sue-faq-search-clear"
                    aria-label="Clear search"
                    onClick={() => onChange('')}
                >
                    <X
                        size={19}
                        aria-hidden="true"
                    />
                </button>
            )}
        </div>
    )
}

/* =========================================================
   HERO
   ========================================================= */

function FAQHero({
    content,
    showSearch,
    search,
    isSearching,
    onSearchChange,
}) {
    return (
        <section className="sue-faq-hero">
            <div className="sue-faq-container">
                <div className="sue-faq-hero-inner sue-v2-info-document-hero">
                    <div className="sue-v2-info-hero-copy">
                    {content.enabled && (
                        <>
                            <div className="sue-faq-hero-icon">
                                <CircleHelp
                                    size={38}
                                    strokeWidth={1.4}
                                    aria-hidden="true"
                                />
                            </div>

                            {content.eyebrow && (
                                <span className="sue-faq-eyebrow">
                                    {content.eyebrow}
                                </span>
                            )}
                        </>
                    )}

                    <h1>
                        {content.title}
                    </h1>

                    {content.enabled &&
                        content.description && (
                            <p>
                                {content.description}
                            </p>
                        )}

                    </div>
                    {showSearch && (
                        <div className="sue-v2-info-search-panel">
                            <span className="sue-v2-chapter-caption">Find an answer</span>
                        <FAQSearch
                            value={search}
                            placeholder={
                                content.searchPlaceholder
                            }
                            isSearching={
                                isSearching
                            }
                            onChange={
                                onSearchChange
                            }
                        />
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CATEGORY BUTTON
   ========================================================= */

function FAQCategoryButton({
    category,
    selected,
    count,
    showCount,
    onSelect,
}) {
    return (
        <button
            type="button"
            className={[
                'sue-faq-category-button',

                selected
                    ? 'sue-faq-category-active'
                    : '',
            ].filter(Boolean).join(' ')}
            aria-pressed={selected}
            onClick={() => {
                onSelect(category.id)
            }}
        >
            <FAQIcon
                name={category.icon}
                size={20}
            />

            <span className="sue-faq-category-name">
                {category.title ??
                    category.name}
            </span>

            {showCount && (
                <span className="sue-faq-category-count">
                    {count ?? 0}
                </span>
            )}
        </button>
    )
}

/* =========================================================
   CATEGORY SIDEBAR
   ========================================================= */

function FAQCategories({
    categories,
    selectedCategory,
    totalQuestions,
    showCounts,
    support,
    onSelect,
}) {
    return (
        <aside className="sue-faq-sidebar">
            <details open className="sue-faq-category-panel sue-v2-info-index">
                <summary>Categories</summary>

                <nav
                    className="sue-faq-category-list"
                    aria-label="FAQ categories"
                >
                    <FAQCategoryButton
                        category={{
                            id: '',
                            title: 'All Questions',
                            icon: 'help',
                        }}
                        selected={
                            !selectedCategory
                        }
                        count={totalQuestions}
                        showCount={showCounts}
                        onSelect={onSelect}
                    />

                    {categories.map(
                        (category) => (
                            <FAQCategoryButton
                                key={category.id}
                                category={category}
                                selected={
                                    selectedCategory ===
                                    category.id
                                }
                                count={
                                    category.questionCount
                                }
                                showCount={showCounts}
                                onSelect={onSelect}
                            />
                        )
                    )}
                </nav>
            </details>

            {support?.enabled &&
                support.primaryAction && (
                    <div className="sue-faq-sidebar-help">
                        <MessageCircle
                            size={29}
                            strokeWidth={1.5}
                            aria-hidden="true"
                        />

                        <h3>
                            {support.title ||
                                'Need assistance?'}
                        </h3>

                        {support.description && (
                            <p>
                                {support.description}
                            </p>
                        )}

                        <FAQAction
                            action={
                                support.primaryAction
                            }
                            secondary
                        />
                    </div>
                )}
        </aside>
    )
}

/* =========================================================
   QUESTION ACCORDION
   ========================================================= */

function FAQQuestion({
    question,
    expanded,
    onToggle,
}) {
    const uniqueId = useId()

    const buttonId =
        `${uniqueId}-button`

    const panelId =
        `${uniqueId}-panel`

    const paragraphs =
        normalizeParagraphs(
            question.answer ??
            question.paragraphs
        )

    const action =
        normalizeAction(question.action)

    return (
        <article
            className={[
                'sue-faq-question',

                expanded
                    ? 'sue-faq-question-expanded'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            <h3 className="sue-faq-question-heading">
                <button
                    id={buttonId}
                    type="button"
                    className="sue-faq-question-trigger"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => {
                        onToggle(question.id)
                    }}
                >
                    <span>
                        {question.question ??
                            question.title}
                    </span>

                    <span className="sue-faq-question-icon">
                        <ChevronDown
                            size={21}
                            strokeWidth={1.8}
                            aria-hidden="true"
                        />
                    </span>
                </button>
            </h3>

            <div
                id={panelId}
                className="sue-faq-answer"
                aria-labelledby={buttonId}
                hidden={!expanded}
            >
                <div className="sue-faq-answer-inner">
                    {paragraphs.map(
                        (paragraph, index) => (
                            <p key={index}>
                                {paragraph}
                            </p>
                        )
                    )}

                    {action && (
                        <Link
                            to={action.href}
                            className="sue-faq-answer-link"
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
        </article>
    )
}

/* =========================================================
   QUESTION GROUP
   ========================================================= */

function FAQQuestionGroup({
    category,
    questions,
    isQuestionOpen,
    onToggle,
    showHeading = true,
}) {
    if (!questions?.length) {
        return null
    }

    return (
        <section className="sue-faq-question-group">
            {showHeading && category && (
                <div className="sue-faq-group-heading">
                    <div className="sue-faq-group-icon">
                        <FAQIcon
                            name={category.icon}
                            size={22}
                        />
                    </div>

                    <div>
                        <h2>
                            {category.title ??
                                category.name}
                        </h2>

                        {category.description && (
                            <p>
                                {category.description}
                            </p>
                        )}
                    </div>
                </div>
            )}

            <div className="sue-faq-question-list">
                {questions.map(
                    (question) => (
                        <FAQQuestion
                            key={question.id}
                            question={question}
                            expanded={
                                isQuestionOpen(
                                    question.id
                                )
                            }
                            onToggle={onToggle}
                        />
                    )
                )}
            </div>
        </section>
    )
}

/* =========================================================
   RESULTS TOOLBAR
   ========================================================= */

function FAQResultsToolbar({
    count,
    search,
    categoryName,
    showQuestionCount,
    showExpandControls,
    allExpanded,
    isSearching,
    onExpandAll,
    onCollapseAll,
}) {
    return (
        <div className="sue-faq-results-toolbar">
            <div
                className="sue-faq-results-information"
                aria-live="polite"
            >
                <h2>
                    {search
                        ? 'Search Results'
                        : categoryName ||
                        'All Questions'}
                </h2>

                {isSearching ? (
                    <p>
                        Searching questions...
                    </p>
                ) : (
                    showQuestionCount && (
                        <p>
                            {count}{' '}

                            {count === 1
                                ? 'question'
                                : 'questions'}

                            {search && ' found'}
                        </p>
                    )
                )}
            </div>

            {showExpandControls &&
                count > 0 &&
                !isSearching && (
                    <div className="sue-faq-expand-controls">
                        <button
                            type="button"
                            onClick={
                                allExpanded
                                    ? onCollapseAll
                                    : onExpandAll
                            }
                        >
                            {allExpanded ? (
                                <Minus
                                    size={16}
                                    aria-hidden="true"
                                />
                            ) : (
                                <Plus
                                    size={16}
                                    aria-hidden="true"
                                />
                            )}

                            {allExpanded
                                ? 'Collapse All'
                                : 'Expand All'}
                        </button>
                    </div>
                )}
        </div>
    )
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function FAQEmpty({
    hasFilters,
    support,
    onReset,
}) {
    return (
        <div className="sue-faq-empty">
            <div className="sue-faq-empty-icon">
                {hasFilters ? (
                    <Search
                        size={34}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />
                ) : (
                    <CircleHelp
                        size={34}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />
                )}
            </div>

            <h2>
                {hasFilters
                    ? 'No matching questions'
                    : 'No questions available'}
            </h2>

            <p>
                {hasFilters
                    ? 'Try another search term or select a different category.'
                    : 'There are currently no published questions in this section.'}
            </p>

            <div className="sue-faq-actions">
                {hasFilters && (
                    <button
                        type="button"
                        className="sue-faq-button sue-faq-button-primary"
                        onClick={onReset}
                    >
                        <RefreshCw
                            size={16}
                            aria-hidden="true"
                        />

                        Clear Filters
                    </button>
                )}

                {support?.enabled && (
                    <FAQAction
                        action={
                            support.primaryAction
                        }
                        secondary
                    />
                )}
            </div>
        </div>
    )
}

/* =========================================================
   SUPPORT SECTION
   ========================================================= */

function FAQSupport({ content }) {
    if (!content?.enabled) {
        return null
    }

    return (
        <section className="sue-faq-support">
            <div className="sue-faq-container">
                <div className="sue-faq-support-inner">
                    <MessageCircle
                        size={38}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />

                    {content.eyebrow && (
                        <span className="sue-faq-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    {content.title && (
                        <h2>
                            {content.title}
                        </h2>
                    )}

                    {content.description && (
                        <p>
                            {content.description}
                        </p>
                    )}

                    <div className="sue-faq-actions">
                        <FAQAction
                            action={
                                content.primaryAction
                            }
                        />

                        <FAQAction
                            action={
                                content.secondaryAction
                            }
                            secondary
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function FAQLoading() {
    return (
        <div
            className="sue-faq-state"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                size={36}
                className="sue-faq-spinner"
                aria-hidden="true"
            />

            <h1>
                Loading Frequently Asked Questions
            </h1>

            <p>
                Please wait a moment.
            </p>
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function FAQError({
    error,
    unavailable,
    onRetry,
}) {
    return (
        <div
            className="sue-faq-state"
            role="status"
        >
            <AlertCircle
                size={38}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <h1>
                {unavailable
                    ? 'Frequently Asked Questions'
                    : 'Unable to load questions'}
            </h1>

            <p>
                {text(
                    error,
                    'Frequently asked questions are currently unavailable.'
                )}
            </p>

            <div className="sue-faq-actions">
                {!unavailable && (
                    <button
                        type="button"
                        className="sue-faq-button sue-faq-button-primary"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={17}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}

                <FAQAction
                    action={{
                        label: 'Return Home',
                        href: '/',
                    }}
                    secondary
                />
            </div>
        </div>
    )
}

/* =========================================================
   FAQ EXPERIENCE
   ========================================================= */

function FAQExperience({
    faq,
    presentation,
    searchInput,
    onSearchChange,
    onReset,
    allowMultipleOpen,
}) {
    const {
        hero,
        support,
        settings,
    } = presentation

    const categories =
        faq.categories ?? []

    const questions =
        faq.questions ?? []

    const activeCategory =
        categories.find(
            (category) =>
                category.id ===
                faq.selectedCategory
        )

    const groups =
        settings.groupByCategory
            ? (faq.groupedQuestions ?? [])
                .map((group) => ({
                    id: group.id,
                    category: group,
                    questions: group.questions,
                }))
            : [{
                id: 'all-questions',
                category: null,
                questions,
            }]

    const showSidebar = (
        settings.showCategories &&
        categories.length > 0
    )

    return (
        <>
            <div className="sue-faq-container">
                <FAQBreadcrumb />
            </div>

            {(faq.content?.isMock ||
                faq.content?.isPreview) && (
                    <div
                        className="sue-faq-preview-notice"
                        role="status"
                    >
                        Development preview — sample
                        questions and answers.
                    </div>
                )}

            <FAQHero
                content={hero}
                showSearch={
                    settings.showSearch
                }
                search={searchInput}
                isSearching={
                    faq.isSearching
                }
                onSearchChange={
                    onSearchChange
                }
            />

            <section className="sue-faq-main">
                <div className="sue-faq-container">
                    {faq.isRefreshing && (
                        <div
                            className="sue-faq-refresh-notice"
                            role="status"
                        >
                            <LoaderCircle
                                size={17}
                                className="sue-faq-spinner"
                                aria-hidden="true"
                            />

                            Updating frequently
                            asked questions...
                        </div>
                    )}

                    <div
                        className={[
                            'sue-faq-main-grid',

                            !showSidebar
                                ? 'sue-faq-main-grid-full'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        {showSidebar && (
                            <FAQCategories
                                categories={
                                    categories
                                }
                                selectedCategory={
                                    faq.selectedCategory
                                }
                                totalQuestions={
                                    faq.searchResultCount
                                }
                                showCounts={
                                    settings.showCategoryCounts
                                }
                                support={support}
                                onSelect={
                                    faq.setCategory
                                }
                            />
                        )}

                        <div
                            className="sue-faq-results"
                            aria-busy={
                                faq.isSearching ||
                                faq.isRefreshing
                            }
                        >
                            <FAQResultsToolbar
                                count={
                                    faq.filteredCount
                                }
                                search={
                                    searchInput.trim()
                                }
                                categoryName={
                                    activeCategory?.title ??
                                    activeCategory?.name
                                }
                                showQuestionCount={
                                    settings.showQuestionCount
                                }
                                showExpandControls={
                                    settings.showExpandControls &&
                                    allowMultipleOpen
                                }
                                allExpanded={
                                    faq.allExpanded
                                }
                                isSearching={
                                    faq.isSearching
                                }
                                onExpandAll={
                                    faq.expandAll
                                }
                                onCollapseAll={
                                    faq.collapseAll
                                }
                            />

                            {faq.isSearching ? (
                                <div
                                    className="sue-faq-searching"
                                    role="status"
                                >
                                    <LoaderCircle
                                        size={25}
                                        className="sue-faq-spinner"
                                        aria-hidden="true"
                                    />

                                    Searching...
                                </div>
                            ) : questions.length > 0 ? (
                                <div className="sue-faq-groups">
                                    {groups.map(
                                        (group) => (
                                            <FAQQuestionGroup
                                                key={group.id}
                                                category={
                                                    group.category
                                                }
                                                questions={
                                                    group.questions
                                                }
                                                isQuestionOpen={
                                                    faq.isQuestionOpen
                                                }
                                                onToggle={
                                                    faq.toggleQuestion
                                                }
                                                showHeading={
                                                    settings.groupByCategory
                                                }
                                            />
                                        )
                                    )}
                                </div>
                            ) : (
                                <FAQEmpty
                                    hasFilters={
                                        faq.hasActiveFilters
                                    }
                                    support={support}
                                    onReset={onReset}
                                />
                            )}
                        </div>
                    </div>
                </div>
            </section>

            <FAQSupport
                content={support}
            />
        </>
    )
}

/* =========================================================
   MAIN FAQ PAGE

   The shared hook owns the request, categories, search,
   filtering and question expansion state.

   The page owns presentation and raw search input.
   ========================================================= */

export default function FAQPage({
    enabled = true,
} = {}) {
    const [searchInput, setSearchInput] =
        useState('')

    /*
     * The hook accepts an accordion mode before its
     * asynchronous configuration is loaded.
     *
     * Multiple expansion is enabled at hook level.
     * The presentation adapter below enforces the
     * published configuration for visible questions.
     */

    const faq = useFAQ({
        enabled,

        allowMultipleOpen: true,

        searchDelay: 150,

        refreshOnReconnect: true,
    })

    const presentation =
        getPresentation(faq.content)

    const allowMultipleOpen =
        presentation.settings.allowMultipleOpen

    const preview = Boolean(
        faq.content?.isMock ||
        faq.content?.isPreview
    )

    usePageSeo(
        presentation.seo,
        {
            enabled: true,

            siteName: 'SUE',

            noIndex: (
                preview ||
                !faq.content ||
                !seoConfig.indexingEnabled
            ),
        }
    )

    function handleSearchChange(value) {
        const nextValue =
            value.slice(
                0,
                MAX_SEARCH_LENGTH
            )

        setSearchInput(nextValue)

        faq.setSearch(nextValue)
    }

    function handleReset() {
        setSearchInput('')

        faq.clearFilters()
    }

    function handleToggleQuestion(questionId) {
        if (
            !allowMultipleOpen &&
            !faq.isQuestionOpen(questionId)
        ) {
            faq.collapseAll()
        }

        faq.toggleQuestion(questionId)
    }

    /*
     * If the configuration changes from multiple to
     * single expansion, display only the latest
     * expanded question.
     */

    const visibleOpenQuestions =
        allowMultipleOpen
            ? faq.expandedQuestions
            : faq.expandedQuestions.slice(-1)

    const faqPresentationState = {
        ...faq,

        toggleQuestion:
            handleToggleQuestion,

        isQuestionOpen: (questionId) =>
            visibleOpenQuestions.includes(
                questionId
            ),
    }

    const unavailable = (
        faq.status === 'disabled' ||
        faq.status === 'unavailable'
    )

    return (
        <div className="sue-faq-page sue-v2-info sue-v2-faq">
            {faq.isLoading && !faq.content ? (
                <FAQLoading />
            ) : unavailable ||
                !faq.content ? (
                <FAQError
                    error={
                        faq.errorMessage
                    }
                    unavailable={
                        unavailable
                    }
                    onRetry={
                        faq.retry ??
                        faq.refresh
                    }
                />
            ) : (
                <FAQExperience
                    faq={
                        faqPresentationState
                    }
                    presentation={
                        presentation
                    }
                    searchInput={
                        searchInput
                    }
                    onSearchChange={
                        handleSearchChange
                    }
                    onReset={
                        handleReset
                    }
                    allowMultipleOpen={
                        allowMultipleOpen
                    }
                />
            )}
        </div>
    )
}