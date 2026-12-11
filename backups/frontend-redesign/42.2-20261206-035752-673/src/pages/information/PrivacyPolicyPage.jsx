import {
    contentConfig,
    seoConfig,
} from '../../config/env.js'

import {
    useEffect,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ShieldCheck,
    ChevronRight,
    ArrowRight,
    CalendarDays,
    FileText,
    LockKeyhole,
    Database,
    Cookie,
    Users,
    Globe,
    Clock3,
    Mail,
    Info,
    AlertCircle,
    RefreshCw,
    LoaderCircle,
    List,
    Eye,
    Settings,
    UserRound,
    Printer,
} from 'lucide-react'

import {
    useLegalPageContent,
    usePageSeo,
} from '../../hooks/usePageContent.js'

import informationalContent from '../../data/informationalContent.js'

import './PrivacyPolicyPage.css'
import './EditorialInformation.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const PREVIEW_ENABLED = (
    contentConfig.previewEnabled
)

const POLICY_ICONS = new Map([
    ['shield', ShieldCheck],
    ['file', FileText],
    ['lock', LockKeyhole],
    ['database', Database],
    ['cookie', Cookie],
    ['users', Users],
    ['globe', Globe],
    ['clock', Clock3],
    ['mail', Mail],
    ['information', Info],
    ['eye', Eye],
    ['settings', Settings],
    ['user', UserRound],
])

const FALLBACK_CONTENT =
    informationalContent['privacy-policy']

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

function normalizeText(value, fallback = '') {
    if (typeof value !== 'string') {
        return fallback
    }

    return value.trim() || fallback
}

function normalizeId(value, fallback = '') {
    const id = String(value ?? '').trim()

    return /^[a-zA-Z0-9_-]{1,128}$/.test(id)
        ? id
        : fallback
}

function isFalse(value) {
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

    const status = normalizeText(
        value.status
    ).toLowerCase()

    return (
        !isFalse(value.enabled) &&
        !isFalse(value.visible) &&
        !isFalse(value.published) &&
        (
            !status ||
            status === 'published' ||
            status === 'active'
        )
    )
}

function normalizeSortOrder(value, fallback = 0) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return fallback
    }

    const order = Number(value)

    return Number.isFinite(order)
        ? order
        : fallback
}

function normalizePath(value) {
    const path = normalizeText(value)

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

        if (url.origin !== 'https://sue.invalid') {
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

    const label = normalizeText(
        value.label ?? value.title
    )

    const href = normalizePath(
        value.href ?? value.path
    )

    return label && href
        ? { label, href }
        : null
}

function normalizeDate(value) {
    if (
        typeof value !== 'string' ||
        !value.trim()
    ) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString()
}

function normalizeTextList(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return value
        .filter(
            (item) =>
                typeof item === 'string' ||
                isVisible(item)
        )
        .map((item, index) => ({
            id: `text-${index}`,

            text: normalizeText(
                typeof item === 'string'
                    ? item
                    : item.text ??
                    item.description ??
                    item.content ??
                    item.label
            ),

            sortOrder: normalizeSortOrder(
                item?.sortOrder,
                index
            ),
        }))
        .filter((item) => item.text)
        .sort(
            (first, second) =>
                first.sortOrder - second.sortOrder
        )
}

function normalizeSubsections(value) {
    if (!Array.isArray(value)) {
        return []
    }

    const seen = new Set()

    return value
        .filter(isVisible)
        .map((item, index) => ({
            id: normalizeId(
                item.id,
                `subsection-${index}`
            ),

            title: normalizeText(
                item.title ?? item.heading
            ),

            paragraphs: normalizeTextList(
                item.paragraphs ??
                (
                    typeof item.description === 'string'
                        ? [item.description]
                        : []
                )
            ),

            items: normalizeTextList(
                item.items ?? item.bullets
            ),

            sortOrder: normalizeSortOrder(
                item.sortOrder,
                index
            ),
        }))
        .filter(
            (item) =>
                item.title &&
                (
                    item.paragraphs.length > 0 ||
                    item.items.length > 0
                )
        )
        .filter((item) => {
            if (seen.has(item.id)) {
                return false
            }

            seen.add(item.id)

            return true
        })
        .sort(
            (first, second) =>
                first.sortOrder - second.sortOrder
        )
}

/* =========================================================
   POLICY SECTION NORMALIZATION
   ========================================================= */

function normalizeSections(value) {
    const source = Array.isArray(value)
        ? value
        : isObject(value)
            ? Object.entries(value).map(
                ([key, section]) => ({
                    ...section,
                    id: section?.id ?? key,
                })
            )
            : []

    const seen = new Set()

    return source
        .filter(isVisible)
        .map((section, index) => {
            const nestedContent = isObject(
                section.content
            )
                ? section.content
                : {}

            const content = {
                ...section,
                ...nestedContent,
            }

            return {
                id: normalizeId(
                    content.id ??
                    content.key ??
                    content.slug,
                    `section-${index}`
                ),

                title: normalizeText(
                    content.title ?? content.heading
                ),

                icon: normalizeText(
                    content.icon,
                    'file'
                ),

                description: normalizeText(
                    content.description
                ),

                paragraphs: normalizeTextList(
                    content.paragraphs ??
                    (
                        typeof section.content === 'string'
                            ? [section.content]
                            : []
                    )
                ),

                items: normalizeTextList(
                    content.items ?? content.bullets
                ),

                subsections: normalizeSubsections(
                    content.subsections
                ),

                note: normalizeText(content.note),

                action: normalizeAction(
                    content.action
                ),

                enabled:
                    isVisible(section) &&
                    isVisible(content),

                sortOrder: normalizeSortOrder(
                    content.sortOrder,
                    index
                ),
            }
        })
        .filter(
            (section) =>
                section.enabled &&
                section.title &&
                (
                    section.description ||
                    section.paragraphs.length > 0 ||
                    section.items.length > 0 ||
                    section.subsections.length > 0 ||
                    section.note
                )
        )
        .filter((section) => {
            if (seen.has(section.id)) {
                return false
            }

            seen.add(section.id)

            return true
        })
        .sort(
            (first, second) =>
                first.sortOrder - second.sortOrder
        )
}

function normalizeRelatedLinks(value) {
    const source = Array.isArray(value)
        ? value
        : isVisible(value) &&
            Array.isArray(value.items)
            ? value.items
            : []

    const seen = new Set()

    return source
        .filter(isVisible)
        .map((item, index) => ({
            id: normalizeId(
                item.id,
                `related-${index}`
            ),

            action: normalizeAction(
                item.action ?? item
            ),

            sortOrder: normalizeSortOrder(
                item.sortOrder,
                index
            ),
        }))
        .filter((item) => item.action)
        .filter((item) => {
            if (seen.has(item.action.href)) {
                return false
            }

            seen.add(item.action.href)

            return true
        })
        .sort(
            (first, second) =>
                first.sortOrder - second.sortOrder
        )
}

/* =========================================================
   PAGE CONTENT NORMALIZATION
   ========================================================= */

function normalizePrivacyPolicy(pageState) {
    if (!isObject(pageState?.content)) {
        return null
    }

    const source = pageState.content

    const policy = isObject(source.policy)
        ? source.policy
        : source

    if (
        isFalse(policy.enabled) ||
        isFalse(policy.visible)
    ) {
        return null
    }

    const hero = isVisible(policy.hero)
        ? policy.hero
        : {}

    const notice = isVisible(policy.notice)
        ? policy.notice
        : {}

    const contact = isVisible(policy.contact)
        ? policy.contact
        : {}

    const support = isVisible(policy.support)
        ? policy.support
        : {}

    const settings = {
        ...pageState.settings,
        ...(
            isObject(policy.settings)
                ? policy.settings
                : {}
        ),
    }

    const sections = normalizeSections(
        policy.sections
    )

    if (isVisible(policy.introduction)) {
        const introduction = normalizeSections([
            {
                ...policy.introduction,

                id: policy.introduction.id ??
                    'introduction',

                sortOrder: normalizeSortOrder(
                    policy.introduction.sortOrder,
                    -1
                ),
            },
        ])

        for (const section of introduction) {
            if (
                !sections.some(
                    (item) => item.id === section.id
                )
            ) {
                sections.push(section)
            }
        }

        sections.sort(
            (first, second) =>
                first.sortOrder - second.sortOrder
        )
    }

    const relatedLinks = normalizeRelatedLinks(
        policy.relatedLinks
    )

    const version = pageState.version

    const effectiveDate = normalizeDate(
        pageState.effectiveDate
    )

    const isPublished = (
        pageState.canDisplayAsOfficialPolicy === true &&
        Boolean(version) &&
        Boolean(effectiveDate) &&
        sections.length > 0 &&
        !isFalse(policy.published) &&
        (
            !policy.status ||
            policy.status === 'published'
        )
    )

    return {
        title: normalizeText(
            hero.title ?? policy.title,
            'Privacy Policy'
        ),

        eyebrow: normalizeText(
            hero.eyebrow ?? policy.eyebrow
        ),

        description: normalizeText(
            hero.description ??
            policy.description
        ),

        showHero:
            !isObject(policy.hero) ||
            isVisible(policy.hero),

        version,

        effectiveDate,

        updatedAt: normalizeDate(
            pageState.updatedAt
        ),

        publishedAt: normalizeDate(
            pageState.publishedAt
        ),

        status:
            pageState.metadata?.status ??
            'unknown',

        isPublished,

        notice: {
            enabled: isVisible(policy.notice),

            title: normalizeText(
                notice.title
            ),

            description: normalizeText(
                notice.description
            ),
        },

        sections,

        contact: {
            enabled: isVisible(policy.contact),

            title: normalizeText(
                contact.title
            ),

            description: normalizeText(
                contact.description
            ),

            action: normalizeAction(
                contact.action ??
                contact.primaryAction
            ),
        },

        support: {
            enabled: isVisible(policy.support),

            eyebrow: normalizeText(
                support.eyebrow
            ),

            title: normalizeText(
                support.title
            ),

            description: normalizeText(
                support.description
            ),

            primaryAction: normalizeAction(
                support.primaryAction
            ),

            secondaryAction: normalizeAction(
                support.secondaryAction
            ),
        },

        relatedLinks,

        settings: {
            showBreadcrumb:
                !isFalse(settings.showBreadcrumb),

            showTableOfContents:
                !isFalse(settings.showTableOfContents),

            showSectionNumbers:
                !isFalse(settings.showSectionNumbers),

            showVersion:
                !isFalse(settings.showVersion),

            showEffectiveDate:
                !isFalse(settings.showEffectiveDate),

            showUpdatedAt:
                !isFalse(
                    settings.showUpdatedAt ??
                    settings.showLastUpdated
                ),

            showRelatedLinks:
                !isFalse(settings.showRelatedLinks),

            showContact:
                !isFalse(settings.showContact),

            showSupport:
                !isFalse(settings.showSupport),

            showPrintButton:
                !isFalse(settings.showPrintButton),
        },
    }
}

/* =========================================================
   DATE FORMATTING
   ========================================================= */

function formatPolicyDate(value) {
    if (!value) {
        return ''
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return ''
    }

    return new Intl.DateTimeFormat(
        'en-KE',
        {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'Africa/Nairobi',
        }
    ).format(date)
}

/* =========================================================
   SHARED COMPONENTS
   ========================================================= */

function PolicyIcon({
    name,
    size = 22,
    className = '',
}) {
    const Icon =
        POLICY_ICONS.get(name) ?? FileText

    return (
        <Icon
            size={size}
            strokeWidth={1.6}
            className={className}
            aria-hidden="true"
        />
    )
}

function PolicyAction({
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
                'sue-privacy-button',
                secondary
                    ? 'sue-privacy-button-secondary'
                    : 'sue-privacy-button-primary',
            ].join(' ')}
        >
            <span>{action.label}</span>

            <ArrowRight
                size={17}
                aria-hidden="true"
            />
        </Link>
    )
}

function PolicyParagraphs({ paragraphs }) {
    if (!paragraphs.length) {
        return null
    }

    return (
        <div className="sue-privacy-paragraphs">
            {paragraphs.map((paragraph) => (
                <p key={paragraph.id}>
                    {paragraph.text}
                </p>
            ))}
        </div>
    )
}

function PolicyTextList({ items }) {
    if (!items.length) {
        return null
    }

    return (
        <ul className="sue-privacy-list">
            {items.map((item) => (
                <li key={item.id}>
                    {item.text}
                </li>
            ))}
        </ul>
    )
}

/* =========================================================
   BREADCRUMB
   ========================================================= */

function PrivacyBreadcrumb({ title }) {
    return (
        <nav
            className="sue-privacy-breadcrumb"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                {title}
            </span>
        </nav>
    )
}

/* =========================================================
   POLICY METADATA
   ========================================================= */

function PolicyMetadata({
    content,
    isPreview,
}) {
    const { settings } = content

    const effectiveDate = formatPolicyDate(
        content.effectiveDate
    )

    const updatedAt = formatPolicyDate(
        content.updatedAt
    )

    return (
        <div className="sue-privacy-metadata">
            {isPreview && (
                <span className="sue-privacy-draft">
                    Development Preview
                </span>
            )}

            {settings.showVersion &&
                content.version && (
                    <span>
                        <FileText
                            size={16}
                            aria-hidden="true"
                        />

                        Version {content.version}
                    </span>
                )}

            {settings.showEffectiveDate &&
                effectiveDate && (
                    <span>
                        <CalendarDays
                            size={16}
                            aria-hidden="true"
                        />

                        Effective: {effectiveDate}
                    </span>
                )}

            {settings.showUpdatedAt &&
                updatedAt && (
                    <span>
                        <Clock3
                            size={16}
                            aria-hidden="true"
                        />

                        Updated: {updatedAt}
                    </span>
                )}
        </div>
    )
}

/* =========================================================
   HERO
   ========================================================= */

function PrivacyHero({
    content,
    isPreview,
}) {
    return (
        <section className="sue-privacy-hero">
            <div className="sue-privacy-container">
                <div className="sue-privacy-hero-inner sue-v2-info-document-hero">
                    <div className="sue-v2-info-hero-copy">
                    {content.showHero && (
                        <div className="sue-privacy-hero-icon">
                            <ShieldCheck
                                size={43}
                                strokeWidth={1.4}
                                aria-hidden="true"
                            />
                        </div>
                    )}

                    {content.showHero &&
                        content.eyebrow && (
                            <span className="sue-privacy-eyebrow">
                                {content.eyebrow}
                            </span>
                        )}

                    <h1>{content.title}</h1>

                    {content.showHero &&
                        content.description && (
                            <p>{content.description}</p>
                        )}

                    </div>
                    <div className="sue-v2-info-document-meta">
                    <PolicyMetadata
                        content={content}
                        isPreview={isPreview}
                    />
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   POLICY NOTICE
   ========================================================= */

function PolicyNotice({
    notice,
    isPreview,
}) {
    const hasNotice = (
        notice.enabled &&
        (
            notice.title ||
            notice.description
        )
    )

    if (!isPreview && !hasNotice) {
        return null
    }

    return (
        <div
            className={[
                'sue-privacy-notice',
                isPreview
                    ? 'sue-privacy-notice-preview'
                    : '',
            ].filter(Boolean).join(' ')}
            role="note"
        >
            {isPreview ? (
                <AlertCircle
                    size={22}
                    aria-hidden="true"
                />
            ) : (
                <Info
                    size={22}
                    aria-hidden="true"
                />
            )}

            <div>
                <strong>
                    {isPreview
                        ? 'Development preview'
                        : notice.title ||
                        'Important information'}
                </strong>

                {isPreview && (
                    <p>
                        This content is provided for
                        website development and is not
                        an approved or effective privacy
                        policy.
                    </p>
                )}

                {hasNotice &&
                    notice.description && (
                        <p>{notice.description}</p>
                    )}
            </div>
        </div>
    )
}

/* =========================================================
   POLICY TOOLBAR
   ========================================================= */

function PolicyToolbar({
    showPrintButton,
    isPublished,
    sectionCount,
}) {
    return (
        <div className="sue-privacy-toolbar">
            <span className="sue-privacy-section-count">
                <FileText
                    size={17}
                    aria-hidden="true"
                />

                {sectionCount}{' '}
                {sectionCount === 1
                    ? 'policy section'
                    : 'policy sections'}
            </span>

            {showPrintButton && isPublished && (
                <button
                    type="button"
                    className="sue-privacy-print-button"
                    onClick={() => window.print()}
                >
                    <Printer
                        size={17}
                        aria-hidden="true"
                    />

                    Print Policy
                </button>
            )}
        </div>
    )
}

/* =========================================================
   TABLE OF CONTENTS
   ========================================================= */

function PolicyNavigation({
    sections,
    showNumbers,
    activeSection,
    contact,
}) {
    return (
        <aside className="sue-privacy-sidebar">
            <details open className="sue-privacy-navigation-panel sue-v2-info-index">
                <summary><List size={20} aria-hidden="true" /> On This Page</summary>

                <nav
                    className="sue-privacy-navigation"
                    aria-label="Privacy policy sections"
                >
                    {sections.map(
                        (section, index) => (
                            <a
                                key={section.id}
                                href={`#privacy-${section.id}`}
                                aria-current={
                                    activeSection === section.id
                                        ? 'location'
                                        : undefined
                                }
                                className={
                                    activeSection === section.id
                                        ? 'is-active'
                                        : ''
                                }
                            >
                                {showNumbers && (
                                    <span className="sue-privacy-nav-number">
                                        {String(
                                            index + 1
                                        ).padStart(2, '0')}
                                    </span>
                                )}

                                <span className="sue-privacy-nav-label">
                                    {section.title}
                                </span>

                                <ChevronRight
                                    size={14}
                                    aria-hidden="true"
                                />
                            </a>
                        )
                    )}
                </nav>
            </details>

            {contact?.enabled &&
                contact.title && (
                    <div className="sue-privacy-sidebar-help">
                        <Mail
                            size={28}
                            strokeWidth={1.5}
                            aria-hidden="true"
                        />

                        <h3>{contact.title}</h3>

                        {contact.description && (
                            <p>{contact.description}</p>
                        )}

                        <PolicyAction
                            action={contact.action}
                            secondary
                        />
                    </div>
                )}
        </aside>
    )
}

/* =========================================================
   ACTIVE SECTION TRACKING
   ========================================================= */

function useActivePolicySection(sections) {
    const [activeSection, setActiveSection] =
        useState('')

    const sectionKey = sections
        .map((section) => section.id)
        .join('|')

    useEffect(() => {
        if (!sectionKey) {
            return undefined
        }

        const ids = sectionKey.split('|')

        let frame = null

        function updateActiveSection() {
            frame = null

            let current = ids[0]

            for (const id of ids) {
                const element =
                    document.getElementById(
                        `privacy-${id}`
                    )

                if (
                    element &&
                    element.getBoundingClientRect().top <= 160
                ) {
                    current = id
                }
            }

            setActiveSection(current)
        }

        function handleScroll() {
            if (frame !== null) {
                return
            }

            frame = window.requestAnimationFrame(
                updateActiveSection
            )
        }

        handleScroll()

        window.addEventListener(
            'scroll',
            handleScroll,
            { passive: true }
        )

        window.addEventListener(
            'resize',
            handleScroll
        )

        return () => {
            window.removeEventListener(
                'scroll',
                handleScroll
            )

            window.removeEventListener(
                'resize',
                handleScroll
            )

            if (frame !== null) {
                window.cancelAnimationFrame(frame)
            }
        }
    }, [sectionKey])

    return sections.some(
        (section) => section.id === activeSection
    )
        ? activeSection
        : sections[0]?.id ?? ''
}

/* =========================================================
   POLICY SUBSECTIONS
   ========================================================= */

function PolicySubsections({ subsections }) {
    if (!subsections.length) {
        return null
    }

    return (
        <div className="sue-privacy-subsections">
            {subsections.map((subsection) => (
                <div
                    key={subsection.id}
                    className="sue-privacy-subsection"
                >
                    <h3>{subsection.title}</h3>

                    <PolicyParagraphs
                        paragraphs={
                            subsection.paragraphs
                        }
                    />

                    <PolicyTextList
                        items={subsection.items}
                    />
                </div>
            ))}
        </div>
    )
}

/* =========================================================
   POLICY SECTION
   ========================================================= */

function PrivacyPolicySection({
    section,
    index,
    showNumbers,
}) {
    const sectionId =
        `privacy-${section.id}`

    const headingId =
        `${sectionId}-heading`

    return (
        <section
            id={sectionId}
            aria-labelledby={headingId}
            className="sue-privacy-section"
        >
            <div className="sue-privacy-section-heading">
                <div className="sue-privacy-section-icon">
                    <PolicyIcon
                        name={section.icon}
                        size={24}
                    />
                </div>

                <h2 id={headingId}>
                    {showNumbers && (
                        <span className="sue-privacy-section-number">
                            {index + 1}.
                        </span>
                    )}

                    {section.title}
                </h2>
            </div>

            <div className="sue-privacy-section-body">
                {section.description && (
                    <p>{section.description}</p>
                )}

                <PolicyParagraphs
                    paragraphs={section.paragraphs}
                />

                <PolicyTextList
                    items={section.items}
                />

                <PolicySubsections
                    subsections={
                        section.subsections
                    }
                />

                {section.note && (
                    <div className="sue-privacy-section-note">
                        <Info
                            size={19}
                            aria-hidden="true"
                        />

                        <p>{section.note}</p>
                    </div>
                )}

                {section.action && (
                    <div className="sue-privacy-section-actions">
                        <PolicyAction
                            action={section.action}
                        />
                    </div>
                )}
            </div>
        </section>
    )
}

/* =========================================================
   RELATED INFORMATION
   ========================================================= */

function PolicyRelatedInformation({ links }) {
    if (!links.length) {
        return null
    }

    return (
        <div className="sue-privacy-related">
            <h3>Related Information</h3>

            <div className="sue-privacy-related-links">
                {links.map(({ id, action }) => (
                    <Link
                        key={id}
                        to={action.href}
                    >
                        {action.label}

                        <ArrowRight
                            size={16}
                            aria-hidden="true"
                        />
                    </Link>
                ))}
            </div>
        </div>
    )
}

/* =========================================================
   SUPPORT SECTION
   ========================================================= */

function PrivacySupport({ content }) {
    if (
        !content?.enabled ||
        !content.title
    ) {
        return null
    }

    return (
        <section className="sue-privacy-support">
            <div className="sue-privacy-container">
                <div className="sue-privacy-support-inner">
                    <LockKeyhole
                        size={38}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />

                    {content.eyebrow && (
                        <span className="sue-privacy-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    <h2>{content.title}</h2>

                    {content.description && (
                        <p>{content.description}</p>
                    )}

                    <div className="sue-privacy-actions">
                        <PolicyAction
                            action={
                                content.primaryAction
                            }
                        />

                        <PolicyAction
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
   EMPTY DEVELOPMENT DOCUMENT
   ========================================================= */

function EmptyPolicyPreview() {
    return (
        <div className="sue-privacy-empty">
            <FileText
                size={42}
                strokeWidth={1.4}
                aria-hidden="true"
            />

            <h2>Policy Content Pending</h2>

            <p>
                No approved privacy policy sections
                have been configured.
            </p>

            <p>
                Published policy content will appear
                here once it has been reviewed and
                made available.
            </p>
        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function PrivacyLoading() {
    return (
        <div
            className="sue-privacy-state"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                size={37}
                className="sue-privacy-spinner"
                aria-hidden="true"
            />

            <h1>Loading Privacy Policy</h1>

            <p>Please wait a moment.</p>
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function PrivacyError({
    error,
    onRetry,
}) {
    return (
        <div
            className="sue-privacy-state"
            role="status"
        >
            <AlertCircle
                size={40}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <h1>Privacy Policy Unavailable</h1>

            <p>
                {error ||
                    'A published privacy policy is not currently available.'}
            </p>

            <div className="sue-privacy-actions">
                {onRetry && (
                    <button
                        type="button"
                        className="sue-privacy-button sue-privacy-button-primary"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={17}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}

                <PolicyAction
                    action={{
                        label: 'Contact Us',
                        href: '/contact',
                    }}
                    secondary
                />
            </div>
        </div>
    )
}

/* =========================================================
   MAIN PRIVACY POLICY PAGE
   ========================================================= */

export default function PrivacyPolicyPage({
    content: providedContent,
}) {
    const pageState = useLegalPageContent(
        'privacy-policy',
        {
            content: providedContent,

            fallbackContent: FALLBACK_CONTENT,

            allowFallback: PREVIEW_ENABLED,

            allowPreview: PREVIEW_ENABLED,

            includeDisabled: false,

            applySeo: false,

            keepPreviousContent: false,

            refreshOnReconnect: true,

            refreshOnFocus: true,
        }
    )

    const content = normalizePrivacyPolicy(
        pageState
    )

    const isPreview = (
        PREVIEW_ENABLED &&
        (
            pageState.isPreview ||
            pageState.isMock
        )
    )

    const isLoading = (
        pageState.isLoading ||
        pageState.isRefreshing
    )

    const canDisplay = Boolean(
        pageState.enabled &&
        !pageState.hasError &&
        !isLoading &&
        content &&
        (
            content.isPublished ||
            isPreview
        )
    )

    const activeSection =
        useActivePolicySection(
            canDisplay
                ? content.sections
                : []
        )

    usePageSeo(
        {
            ...pageState.seo,

            title:
                pageState.seo?.title ||
                'Privacy Policy | SUE',

            robots: {
                ...pageState.seo?.robots,

                index: (
                    seoConfig.indexingEnabled &&
                    canDisplay &&
                    !isPreview &&
                    content?.isPublished === true &&
                    pageState.seo?.robots?.index !== false
                ),

                follow: (
                    canDisplay &&
                    !isPreview &&
                    pageState.seo?.robots?.follow !== false
                ),
            },
        },
        {
            enabled: true,

            noIndex: (
                !canDisplay ||
                isPreview ||
                !content?.isPublished
            ),
        }
    )

    if (isLoading) {
        return (
            <div className="sue-privacy-page">
                <PrivacyLoading />
            </div>
        )
    }

    if (!canDisplay) {
        return (
            <div className="sue-privacy-page">
                <PrivacyError
                    error={
                        pageState.errorMessage ||
                        'An approved privacy policy is not currently available.'
                    }
                    onRetry={
                        pageState.enabled
                            ? pageState.retry
                            : undefined
                    }
                />
            </div>
        )
    }

    const showNavigation = (
        content.settings.showTableOfContents &&
        content.sections.length > 0
    )

    const showNumbers =
        content.settings.showSectionNumbers

    const showContact = (
        content.settings.showContact &&
        content.contact.enabled
    )

    const supportContent = (
        content.settings.showSupport &&
        content.support.enabled
    )
        ? content.support
        : !showNavigation && showContact
            ? {
                ...content.contact,

                primaryAction:
                    content.contact.action,
            }
            : null

    return (
        <div
            className={[
                'sue-privacy-page',
                'sue-v2-info sue-v2-document',

                isPreview
                    ? 'sue-privacy-page-preview'
                    : '',
            ].filter(Boolean).join(' ')}
            aria-busy={pageState.isFetching}
        >
            {content.settings.showBreadcrumb && (
                <div className="sue-privacy-container">
                    <PrivacyBreadcrumb
                        title={content.title}
                    />
                </div>
            )}

            <PrivacyHero
                content={content}
                isPreview={isPreview}
            />

            <div className="sue-privacy-main">
                <div className="sue-privacy-container">
                    <div
                        className={[
                            'sue-privacy-main-grid',

                            !showNavigation
                                ? 'sue-privacy-main-single'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        {showNavigation && (
                            <PolicyNavigation
                                sections={content.sections}
                                showNumbers={showNumbers}
                                activeSection={activeSection}
                                contact={
                                    showContact
                                        ? content.contact
                                        : null
                                }
                            />
                        )}

                        <div className="sue-privacy-content">
                            <PolicyNotice
                                notice={content.notice}
                                isPreview={isPreview}
                            />

                            {content.sections.length > 0 ? (
                                <>
                                    <PolicyToolbar
                                        sectionCount={
                                            content.sections.length
                                        }
                                        showPrintButton={
                                            content.settings.showPrintButton
                                        }
                                        isPublished={
                                            content.isPublished &&
                                            !isPreview
                                        }
                                    />

                                    <article
                                        className="sue-privacy-document"
                                        aria-label={content.title}
                                    >
                                        {content.sections.map(
                                            (section, index) => (
                                                <PrivacyPolicySection
                                                    key={section.id}
                                                    section={section}
                                                    index={index}
                                                    showNumbers={
                                                        showNumbers
                                                    }
                                                />
                                            )
                                        )}
                                    </article>
                                </>
                            ) : (
                                <EmptyPolicyPreview />
                            )}

                            {content.settings.showRelatedLinks && (
                                <PolicyRelatedInformation
                                    links={
                                        content.relatedLinks
                                    }
                                />
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <PrivacySupport
                content={supportContent}
            />
        </div>
    )
}