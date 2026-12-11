import {
    contentConfig,
    IS_DEVELOPMENT,
} from '../../config/env.js'

import { useState } from 'react'
import { Link } from 'react-router-dom'

import {
    ArrowRight,
    BookOpen,
    Heart,
    Sprout,
    Users,
    Compass,
    Target,
    Eye,
    ChevronRight,
    AlertCircle,
    RefreshCw,
    LoaderCircle,
    MessageCircle,
    ShieldCheck,
    Handshake,
    FileText,
} from 'lucide-react'

import {
    usePageContent,
    getVisibleContentItems,
} from '../../hooks/usePageContent.js'

import informationalContent from '../../data/informationalContent.js'

import './AboutPage.css'
import '../information/EditorialInformation.css'

/* =========================================================
   SUE — ABOUT PAGE
   ========================================================= */

const PAGE_KEY = 'about'

const DEVELOPMENT_MODE =
    IS_DEVELOPMENT

const PREVIEW_ENABLED =
    contentConfig.previewEnabled

const FALLBACK_CONTENT = {
    ...informationalContent.about,

    isMock: true,

    isPreview: true,
}

/* =========================================================
   CONTENT HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeText(value, fallback = '') {
    return typeof value === 'string'
        ? value.trim()
        : fallback
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
}

function normalizePath(value) {
    const path = normalizeText(value)

    if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        path.includes('\\')
    ) {
        return ''
    }

    try {
        const base = 'https://sue.invalid'

        const url = new URL(path, base)

        if (url.origin !== base) {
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

function normalizeImage(value) {
    const image = normalizeText(value)

    if (
        !image ||
        typeof window === 'undefined'
    ) {
        return ''
    }

    try {
        const url = new URL(
            image,
            window.location.origin
        )

        if (
            url.origin !== window.location.origin ||
            !['http:', 'https:'].includes(url.protocol)
        ) {
            return ''
        }

        return url.href
    } catch {
        return ''
    }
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
        .map(
            (paragraph) =>
                paragraph.trim()
        )
        .filter(Boolean)
}

function normalizeItems(value) {
    const seen = new Set()

    return getVisibleContentItems(value)
        .filter(isObject)
        .map((item, index) => ({
            ...item,

            id: String(
                item.id ??
                item.key ??
                `item-${index}`
            ),

            title: normalizeText(
                item.title ??
                item.heading ??
                item.name
            ),

            description: normalizeText(
                item.description
            ),
        }))
        .filter((item) => {
            if (seen.has(item.id)) {
                return false
            }

            seen.add(item.id)

            return true
        })
}

function getSectionTitle(content) {
    return normalizeText(
        content?.title ??
        content?.heading
    )
}

/* =========================================================
   ICON COMPONENT
   ========================================================= */

function AboutIcon({
    name,
    size = 26,
    className = '',
}) {
    const props = {
        size,

        strokeWidth: 1.6,

        className,

        'aria-hidden': true,
    }

    switch (name) {
        case 'book':
        case 'book-open':
            return <BookOpen {...props} />

        case 'heart':
            return <Heart {...props} />

        case 'users':
            return <Users {...props} />

        case 'compass':
            return <Compass {...props} />

        case 'target':
            return <Target {...props} />

        case 'eye':
            return <Eye {...props} />

        case 'message':
        case 'message-circle':
            return <MessageCircle {...props} />

        case 'shield-check':
            return <ShieldCheck {...props} />

        case 'handshake':
            return <Handshake {...props} />

        case 'file-text':
            return <FileText {...props} />

        case 'sprout':
        default:
            return <Sprout {...props} />
    }
}

/* =========================================================
   ACTION COMPONENT
   ========================================================= */

function AboutAction({
    action,
    secondary = false,
}) {
    if (
        !isObject(action) ||
        !isEnabled(action.enabled) ||
        !isEnabled(action.visible)
    ) {
        return null
    }

    const label = normalizeText(
        action.label ??
        action.title
    )

    const href = normalizePath(
        action.href ??
        action.path ??
        action.url
    )

    if (!label || !href) {
        return null
    }

    return (
        <Link
            to={href}
            className={[
                'sue-about-button',

                secondary
                    ? 'sue-about-button-secondary'
                    : 'sue-about-button-primary',
            ].join(' ')}
        >
            <span>{label}</span>

            <ArrowRight
                size={17}
                aria-hidden="true"
            />
        </Link>
    )
}

/* =========================================================
   IMAGE COMPONENT
   ========================================================= */

function AboutImage({
    src,
    alt,
    icon = 'book',
    className = '',
    eager = false,
}) {
    const image = normalizeImage(src)

    const [
        failedImage,
        setFailedImage,
    ] = useState('')

    const showImage =
        Boolean(image) &&
        failedImage !== image

    return (
        <div
            className={[
                'sue-about-image',
                className,
            ].filter(Boolean).join(' ')}
        >
            {showImage ? (
                <img
                    src={image}
                    alt={normalizeText(alt)}
                    loading={
                        eager
                            ? 'eager'
                            : 'lazy'
                    }
                    decoding="async"
                    onError={() =>
                        setFailedImage(image)
                    }
                />
            ) : (
                <div
                    className="sue-about-image-placeholder"
                    aria-hidden="true"
                >
                    <div className="sue-about-image-circle">
                        <AboutIcon
                            name={icon}
                            size={64}
                        />
                    </div>

                    <span>SUE</span>

                    <small>
                        Books · Wellness · Growth
                    </small>
                </div>
            )}
        </div>
    )
}

/* =========================================================
   SECTION HEADING
   ========================================================= */

function SectionHeading({
    eyebrow,
    title,
    description,
    centered = false,
}) {
    return (
        <div
            className={[
                'sue-about-section-heading',

                centered
                    ? 'sue-about-heading-centered'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            {eyebrow && (
                <span className="sue-about-eyebrow">
                    {eyebrow}
                </span>
            )}

            {title && (
                <h2>{title}</h2>
            )}

            {description && (
                <p>{description}</p>
            )}
        </div>
    )
}

/* =========================================================
   BREADCRUMB
   ========================================================= */

function AboutBreadcrumb({
    settings = {},
}) {
    if (!isEnabled(settings.showBreadcrumb)) {
        return null
    }

    return (
        <nav
            className="sue-about-breadcrumb"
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
                About Us
            </span>
        </nav>
    )
}

/* =========================================================
   HERO SECTION
   ========================================================= */

function AboutHero({ content }) {
    const showImage =
        isEnabled(content.showImage)

    return (
        <section className="sue-about-hero">
            <div className="sue-about-container">
                <div
                    className={[
                        'sue-about-hero-grid',

                        !showImage
                            ? 'sue-about-single-column'
                            : '',
                    ].filter(Boolean).join(' ')}
                >
                    <div className="sue-about-hero-content">
                        {isEnabled(content.showEyebrow) &&
                            content.eyebrow && (
                                <span className="sue-about-eyebrow">
                                    {content.eyebrow}
                                </span>
                            )}

                        <h1>
                            {getSectionTitle(content) ||
                                'About SUE'}
                        </h1>

                        {content.description && (
                            <p>
                                {content.description}
                            </p>
                        )}

                        <div className="sue-about-actions">
                            <AboutAction
                                action={content.primaryAction}
                            />

                            <AboutAction
                                action={content.secondaryAction}
                                secondary
                            />
                        </div>
                    </div>

                    {showImage && (
                        <AboutImage
                            src={
                                content.image?.url ??
                                content.image
                            }
                            alt={
                                content.imageAlt ??
                                content.image?.alt
                            }
                            icon="sprout"
                            className="sue-about-hero-image"
                            eager
                        />
                    )}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   STORY SECTION
   ========================================================= */

function AboutStory({ content }) {
    const paragraphs = normalizeParagraphs(
        content.paragraphs ??
        content.description ??
        content.body
    )

    const showImage =
        isEnabled(content.showImage)

    return (
        <section className="sue-about-story sue-about-section">
            <div className="sue-about-container">
                <div
                    className={[
                        'sue-about-story-grid',

                        !showImage
                            ? 'sue-about-single-column'
                            : '',
                    ].filter(Boolean).join(' ')}
                >
                    {showImage && (
                        <AboutImage
                            src={
                                content.image?.url ??
                                content.image
                            }
                            alt={
                                content.imageAlt ??
                                content.image?.alt
                            }
                            icon="book"
                            className="sue-about-story-image"
                        />
                    )}

                    <div className="sue-about-story-content">
                        <SectionHeading
                            eyebrow={content.eyebrow}
                            title={getSectionTitle(content)}
                        />

                        <div className="sue-about-story-paragraphs">
                            {paragraphs.map(
                                (paragraph, index) => (
                                    <p key={index}>
                                        {paragraph}
                                    </p>
                                )
                            )}
                        </div>

                        <AboutAction
                            action={content.action}
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   FOUNDER SECTION
   ========================================================= */

function AboutFounder({ content }) {
    const qualifications =
        getVisibleContentItems(
            content.qualifications
        )
            .map((qualification) => {
                if (
                    typeof qualification === 'string'
                ) {
                    return qualification.trim()
                }

                return normalizeText(
                    qualification?.title ??
                    qualification?.label ??
                    qualification?.name
                )
            })
            .filter(Boolean)

    const paragraphs = normalizeParagraphs(
        content.paragraphs ??
        content.biography ??
        content.description
    )

    const showImage =
        isEnabled(content.showImage)

    return (
        <section className="sue-about-founder sue-about-section">
            <div className="sue-about-container">
                <div
                    className={[
                        'sue-about-founder-grid',

                        !showImage
                            ? 'sue-about-single-column'
                            : '',
                    ].filter(Boolean).join(' ')}
                >
                    {showImage && (
                        <AboutImage
                            src={
                                content.image?.url ??
                                content.image
                            }
                            alt={
                                content.imageAlt ??
                                content.name
                            }
                            icon="users"
                            className="sue-about-founder-image"
                        />
                    )}

                    <div className="sue-about-founder-content">
                        <SectionHeading
                            eyebrow={content.eyebrow}
                            title={
                                getSectionTitle(content) ||
                                content.name
                            }
                        />

                        {content.name && (
                            <h3 className="sue-about-founder-name">
                                {content.name}
                            </h3>
                        )}

                        {content.role && (
                            <span className="sue-about-founder-role">
                                {content.role}
                            </span>
                        )}

                        <div className="sue-about-story-paragraphs">
                            {paragraphs.map(
                                (paragraph, index) => (
                                    <p key={index}>
                                        {paragraph}
                                    </p>
                                )
                            )}
                        </div>

                        {qualifications.length > 0 && (
                            <ul className="sue-about-founder-qualifications">
                                {qualifications.map(
                                    (qualification, index) => (
                                        <li key={index}>
                                            <ShieldCheck
                                                size={17}
                                                aria-hidden="true"
                                            />

                                            <span>
                                                {qualification}
                                            </span>
                                        </li>
                                    )
                                )}
                            </ul>
                        )}

                        <AboutAction
                            action={content.action}
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   MISSION AND VISION
   ========================================================= */

function PurposeCard({
    content,
    icon,
}) {
    return (
        <article className="sue-about-purpose-card">
            <div className="sue-about-icon">
                <AboutIcon
                    name={content.icon ?? icon}
                    size={30}
                />
            </div>

            <h2>
                {getSectionTitle(content)}
            </h2>

            {content.description && (
                <p>
                    {content.description}
                </p>
            )}
        </article>
    )
}

function AboutPurpose({ sections }) {
    return (
        <section className="sue-about-purpose sue-about-section">
            <div className="sue-about-container">
                <div className="sue-about-purpose-grid">
                    {sections.map((section) => (
                        <PurposeCard
                            key={section.key}
                            content={section.content}
                            icon={
                                section.key === 'mission'
                                    ? 'target'
                                    : 'eye'
                            }
                        />
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CORE VALUES
   ========================================================= */

function AboutValues({ content }) {
    const items = normalizeItems(
        content.items
    )

    if (!items.length) {
        return null
    }

    return (
        <section className="sue-about-values sue-about-section">
            <div className="sue-about-container">
                <SectionHeading
                    eyebrow={content.eyebrow}
                    title={getSectionTitle(content)}
                    description={content.description}
                    centered
                />

                <div className="sue-about-values-grid">
                    {items.map((item) => (
                        <article
                            key={item.id}
                            className="sue-about-value-card"
                        >
                            <div className="sue-about-icon">
                                <AboutIcon
                                    name={item.icon}
                                />
                            </div>

                            <h3>
                                {item.title}
                            </h3>

                            {item.description && (
                                <p>
                                    {item.description}
                                </p>
                            )}
                        </article>
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   OFFERINGS
   ========================================================= */

function AboutOfferings({ content }) {
    const items = normalizeItems(
        content.items
    )

    if (!items.length) {
        return null
    }

    return (
        <section className="sue-about-offerings sue-about-section">
            <div className="sue-about-container">
                <SectionHeading
                    eyebrow={content.eyebrow}
                    title={getSectionTitle(content)}
                    description={content.description}
                    centered
                />

                <div className="sue-about-offerings-grid">
                    {items.map((item) => (
                        <article
                            key={item.id}
                            className="sue-about-offering-card"
                        >
                            {isEnabled(item.showImage) && (
                                <AboutImage
                                    src={
                                        item.image?.url ??
                                        item.image
                                    }
                                    alt={
                                        item.imageAlt ??
                                        item.image?.alt
                                    }
                                    icon={item.icon}
                                    className="sue-about-offering-image"
                                />
                            )}

                            <div className="sue-about-offering-content">
                                <h3>
                                    {item.title}
                                </h3>

                                {item.description && (
                                    <p>
                                        {item.description}
                                    </p>
                                )}

                                <AboutAction
                                    action={item.action}
                                    secondary
                                />
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   TEAM SECTION
   ========================================================= */

function AboutTeam({ content }) {
    const members = normalizeItems(
        content.items
    )

    if (!members.length) {
        return null
    }

    return (
        <section className="sue-about-team sue-about-section">
            <div className="sue-about-container">
                <SectionHeading
                    eyebrow={content.eyebrow}
                    title={getSectionTitle(content)}
                    description={content.description}
                    centered
                />

                <div className="sue-about-team-grid">
                    {members.map((member) => (
                        <article
                            key={member.id}
                            className="sue-about-team-card"
                        >
                            <AboutImage
                                src={
                                    member.image?.url ??
                                    member.image
                                }
                                alt={
                                    member.imageAlt ??
                                    member.name ??
                                    member.title
                                }
                                icon="users"
                                className="sue-about-team-image"
                            />

                            <div className="sue-about-team-content">
                                <h3>
                                    {normalizeText(
                                        member.name,
                                        member.title
                                    )}
                                </h3>

                                {member.role && (
                                    <span className="sue-about-team-role">
                                        {member.role}
                                    </span>
                                )}

                                {member.description && (
                                    <p>
                                        {member.description}
                                    </p>
                                )}
                            </div>
                        </article>
                    ))}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CALL TO ACTION
   ========================================================= */

function AboutCallToAction({ content }) {
    return (
        <section className="sue-about-cta">
            <div className="sue-about-container">
                <div className="sue-about-cta-inner">
                    {isEnabled(content.showIcon) && (
                        <AboutIcon
                            name={content.icon ?? 'sprout'}
                            size={38}
                        />
                    )}

                    {content.eyebrow && (
                        <span className="sue-about-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    <h2>
                        {getSectionTitle(content)}
                    </h2>

                    {content.description && (
                        <p>
                            {content.description}
                        </p>
                    )}

                    <div className="sue-about-actions">
                        <AboutAction
                            action={content.primaryAction}
                        />

                        <AboutAction
                            action={content.secondaryAction}
                            secondary
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   SUPPORTED SECTIONS
   ========================================================= */

const SUPPORTED_SECTIONS = new Set([
    'hero',
    'story',
    'founder',
    'mission',
    'vision',
    'values',
    'offerings',
    'team',
    'calltoaction',
])

function getSectionKey(section) {
    return normalizeText(
        section?.key
    ).toLowerCase()
}

function isPurposeSection(section) {
    const key = getSectionKey(section)

    return (
        key === 'mission' ||
        key === 'vision'
    )
}

/* =========================================================
   DYNAMIC SECTION GROUPING

   Adjacent mission and vision sections are grouped
   without overriding the configured section order.
   ========================================================= */

function groupAboutSections(sections) {
    if (!Array.isArray(sections)) {
        return []
    }

    const groups = []

    const seen = new Set()

    const orderedSections = sections
        .filter(
            (section) =>
                section?.enabled === true &&
                isObject(section.content)
        )
        .filter(
            (section) =>
                SUPPORTED_SECTIONS.has(
                    getSectionKey(section)
                )
        )
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )

    for (const section of orderedSections) {
        const key = getSectionKey(section)

        if (seen.has(key)) {
            continue
        }

        seen.add(key)

        if (isPurposeSection(section)) {
            const previousGroup =
                groups[groups.length - 1]

            if (previousGroup?.type === 'purpose') {
                previousGroup.sections.push({
                    ...section,
                    key,
                })
            } else {
                groups.push({
                    id: `purpose-${key}`,

                    type: 'purpose',

                    sections: [{
                        ...section,
                        key,
                    }],
                })
            }

            continue
        }

        groups.push({
            id: key,

            type: key,

            content: section.content,
        })
    }

    return groups
}

/* =========================================================
   SECTION RENDERER
   ========================================================= */

function AboutSection({ section }) {
    const content = section.content

    switch (section.type) {
        case 'hero':
            return (
                <AboutHero
                    content={content}
                />
            )

        case 'story':
            return (
                <AboutStory
                    content={content}
                />
            )

        case 'founder':
            return (
                <AboutFounder
                    content={content}
                />
            )

        case 'purpose':
            return (
                <AboutPurpose
                    sections={section.sections}
                />
            )

        case 'values':
            return (
                <AboutValues
                    content={content}
                />
            )

        case 'offerings':
            return (
                <AboutOfferings
                    content={content}
                />
            )

        case 'team':
            return (
                <AboutTeam
                    content={content}
                />
            )

        case 'calltoaction':
            return (
                <AboutCallToAction
                    content={content}
                />
            )

        default:
            return null
    }
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function AboutLoading() {
    return (
        <div
            className="sue-about-state"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                size={36}
                className="sue-about-spinner"
                aria-hidden="true"
            />

            <h1>
                Loading About SUE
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

function AboutError({
    error,
    onRetry,
    canRetry = true,
}) {
    return (
        <div
            className="sue-about-state"
            role="status"
        >
            <AlertCircle
                size={38}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <h1>
                Content unavailable
            </h1>

            <p>
                {error ||
                    'The About page is currently unavailable.'}
            </p>

            <div className="sue-about-actions">
                {canRetry && (
                    <button
                        type="button"
                        className="sue-about-button sue-about-button-primary"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={17}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}

                <AboutAction
                    action={{
                        label: 'Back to Home',
                        href: '/',
                    }}
                    secondary
                />
            </div>
        </div>
    )
}

/* =========================================================
   REFRESH STATUS
   ========================================================= */

function AboutRefreshStatus({
    isRefreshing,
    hasError,
    onRetry,
}) {
    if (!isRefreshing && !hasError) {
        return null
    }

    return (
        <div
            className="sue-about-refresh-status"
            role="status"
            aria-live="polite"
        >
            {isRefreshing ? (
                <>
                    <LoaderCircle
                        size={16}
                        className="sue-about-spinner"
                        aria-hidden="true"
                    />

                    <span>
                        Updating page content...
                    </span>
                </>
            ) : (
                <>
                    <AlertCircle
                        size={16}
                        aria-hidden="true"
                    />

                    <span>
                        Unable to refresh page content.
                    </span>

                    <button
                        type="button"
                        onClick={onRetry}
                    >
                        Try again
                    </button>
                </>
            )}
        </div>
    )
}

/* =========================================================
   MAIN ABOUT PAGE
   ========================================================= */

export default function AboutPage({
    content: providedContent,

    enabled = true,
}) {
    const pageContent = usePageContent(
        PAGE_KEY,
        {
            enabled,

            content: providedContent,

            fallbackContent: FALLBACK_CONTENT,

            allowFallback: PREVIEW_ENABLED,

            allowPreview: PREVIEW_ENABLED,

            includeDisabled: false,

            applySeo: true,

            refreshOnReconnect: true,

            refreshOnFocus: false,

            keepPreviousContent: true,
        }
    )

    const {
        visibleSections,

        settings,

        isLoading,

        isRefreshing,

        isPreview,

        isMock,

        hasError,

        errorMessage,

        isUsingProvidedContent,

        retry,
    } = pageContent

    const sections = groupAboutSections(
        visibleSections
    )

    const hasHero = sections.some(
        (section) =>
            section.type === 'hero'
    )

    const showPreviewNotice =
        DEVELOPMENT_MODE &&
        (
            isPreview ||
            isMock ||
            (
                PREVIEW_ENABLED &&
                !isUsingProvidedContent
            )
        )

    if (isLoading && !sections.length) {
        return (
            <div className="sue-about-page">
                <AboutLoading />
            </div>
        )
    }

    if (!sections.length) {
        return (
            <div className="sue-about-page">
                <AboutError
                    error={errorMessage}
                    onRetry={retry}
                    canRetry={
                        enabled &&
                        !isUsingProvidedContent
                    }
                />
            </div>
        )
    }

    return (
        <div
            className="sue-about-page sue-v2-info sue-v2-about"
            aria-busy={isRefreshing}
        >
            <div className="sue-about-container">
                <AboutBreadcrumb
                    settings={settings}
                />
            </div>

            {showPreviewNotice && (
                <div className="sue-about-preview-notice">
                    Development preview — sample brand content.
                </div>
            )}

            <AboutRefreshStatus
                isRefreshing={isRefreshing}
                hasError={hasError}
                onRetry={retry}
            />

            {!hasHero && (
                <div className="sue-about-container">
                    <h1 className="sue-about-fallback-title">
                        About SUE
                    </h1>
                </div>
            )}

            {(() => {
                const chapters = sections.filter((section) => (
                    section.type !== 'hero' &&
                    (!['values', 'offerings', 'team'].includes(section.type) ||
                        normalizeItems(section.content.items).length > 0)
                ))
                const labels = {
                    story: 'Our story', founder: 'Founder', purpose: 'Our purpose',
                    values: 'Our values', offerings: 'What we offer', team: 'Our team',
                    calltoaction: 'Discover more',
                }
                const chapterNav = chapters.length > 1 ? (
                    <nav className="sue-v2-about-chapters" aria-label="About page chapters">
                        <span className="sue-v2-chapter-caption">Explore SUE</span>
                        <div>
                            {chapters.map((chapter, index) => (
                                <a key={chapter.id} href={`#about-${chapter.id}`}>
                                    <small aria-hidden="true">{String(index + 1).padStart(2, '0')}</small>
                                    {chapter.content ? getSectionTitle(chapter.content) || labels[chapter.type] : labels[chapter.type]}
                                </a>
                            ))}
                        </div>
                    </nav>
                ) : null
                return (
                    <>
                        {!hasHero && chapterNav}
                        {sections.map((section) => (
                            <div key={section.id} id={`about-${section.id}`} className="sue-v2-about-chapter">
                                <AboutSection section={section} />
                                {section.type === 'hero' && chapterNav}
                            </div>
                        ))}
                    </>
                )
            })()}
        </div>
    )
}