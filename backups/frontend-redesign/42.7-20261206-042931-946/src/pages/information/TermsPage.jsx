import {
    contentConfig,
    seoConfig,
} from '../../config/env.js'

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import {
    Scale,
    FileText,
    ChevronRight,
    ArrowRight,
    CalendarDays,
    Clock3,
    UserRound,
    ShoppingBag,
    CreditCard,
    Truck,
    RotateCcw,
    BookOpen,
    HeartHandshake,
    ShieldCheck,
    Copyright,
    Globe,
    AlertCircle,
    Info,
    Mail,
    List,
    RefreshCw,
    LoaderCircle,
    Printer,
    CheckCircle2,
} from 'lucide-react'

import {
    useLegalPageContent,
    usePageSeo,
} from '../../hooks/usePageContent.js'

import informationalContent from '../../data/informationalContent.js'

import './TermsPage.css'
import './EditorialInformation.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const PREVIEW_ENABLED =
    contentConfig.previewEnabled

const FALLBACK_CONTENT = informationalContent.terms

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
    return typeof value === 'string'
        ? value.trim() || fallback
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

function normalizeId(value, fallback = '') {
    const id = String(value ?? '').trim()

    return /^[a-zA-Z0-9_-]{1,128}$/.test(id)
        ? id
        : fallback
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
        value.href ??
        value.path ??
        value.url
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

function normalizeVersion(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number'
    ) {
        return null
    }

    if (
        typeof value === 'number' &&
        !Number.isFinite(value)
    ) {
        return null
    }

    return String(value).trim().slice(0, 80) || null
}

function normalizeTextList(value) {
    const source = typeof value === 'string'
        ? [value]
        : Array.isArray(value)
            ? value
            : []

    return source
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
                    item.content ??
                    item.description ??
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

function uniqueById(items) {
    const seen = new Set()

    return items.filter((item) => {
        if (seen.has(item.id)) {
            return false
        }

        seen.add(item.id)

        return true
    })
}

/* =========================================================
   SUBSECTION NORMALIZATION
   ========================================================= */

function normalizeSubsections(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return uniqueById(
        value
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
                    item.description ??
                    item.content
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
            .sort(
                (first, second) =>
                    first.sortOrder - second.sortOrder
            )
    )
}

/* =========================================================
   SECTION NORMALIZATION
   ========================================================= */

function normalizeSections(value) {
    const source = Array.isArray(value)
        ? value
        : isObject(value)
            ? Object.entries(value)
                .filter(([, section]) => isObject(section))
                .map(([key, section]) => ({
                    ...section,
                    id: section.id ?? key,
                }))
            : []

    const sections = source
        .filter(isVisible)
        .map((section, index) => {
            const nested = isObject(section.content)
                ? section.content
                : {}

            const content = {
                ...section,
                ...nested,
            }

            return {
                id: normalizeId(
                    content.id ??
                    content.key ??
                    content.slug,
                    `section-${index}`
                ),

                title: normalizeText(
                    content.title ??
                    content.heading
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
                            ? section.content
                            : []
                    )
                ),

                items: normalizeTextList(
                    content.items ??
                    content.bullets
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
        .sort(
            (first, second) =>
                first.sortOrder - second.sortOrder
        )

    return uniqueById(sections)
}

/* =========================================================
   RELATED LINKS
   ========================================================= */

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
            action: normalizeAction(
                item.action ?? item
            ),

            sortOrder: normalizeSortOrder(
                item.sortOrder,
                index
            ),
        }))
        .filter((item) => item.action)
        .sort(
            (first, second) =>
                first.sortOrder - second.sortOrder
        )
        .map((item) => item.action)
        .filter((action) => {
            if (seen.has(action.href)) {
                return false
            }

            seen.add(action.href)

            return true
        })
}

/* =========================================================
   SUPPORT NORMALIZATION
   ========================================================= */

function normalizeSupport(value) {
    if (!isVisible(value)) {
        return {
            enabled: false,
            title: '',
            eyebrow: '',
            description: '',
            primaryAction: null,
            secondaryAction: null,
        }
    }

    return {
        enabled: true,

        eyebrow: normalizeText(value.eyebrow),

        title: normalizeText(value.title),

        description: normalizeText(
            value.description
        ),

        primaryAction: normalizeAction(
            value.primaryAction ??
            value.action
        ),

        secondaryAction: normalizeAction(
            value.secondaryAction
        ),
    }
}

/* =========================================================
   TERMS DOCUMENT NORMALIZATION
   ========================================================= */

function normalizeTerms(pageState) {
    if (!isObject(pageState?.content)) {
        return null
    }

    const source = pageState.content

    const terms = isObject(source.policy)
        ? source.policy
        : isObject(source.terms)
            ? source.terms
            : source

    if (
        isFalse(source.enabled) ||
        isFalse(source.visible) ||
        isFalse(terms.enabled) ||
        isFalse(terms.visible)
    ) {
        return null
    }

    const hero = isVisible(terms.hero)
        ? terms.hero
        : {}

    const notice = isVisible(terms.notice)
        ? terms.notice
        : {}

    const settings = {
        ...pageState.settings,
        ...(
            isObject(terms.settings)
                ? terms.settings
                : {}
        ),
    }

    const sections = normalizeSections(
        terms.sections
    )

    if (isVisible(terms.introduction)) {
        const introduction = normalizeSections([
            {
                ...terms.introduction,

                id: terms.introduction.id ??
                    'introduction',

                sortOrder: normalizeSortOrder(
                    terms.introduction.sortOrder,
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

    const version = normalizeVersion(
        pageState.version
    )

    const effectiveDate = normalizeDate(
        pageState.effectiveDate
    )

    const status = normalizeText(
        terms.status ??
        pageState.metadata?.status,
        'unknown'
    ).toLowerCase()

    const isPublished = (
        pageState.canDisplayAsOfficialPolicy === true &&
        pageState.isMock !== true &&
        pageState.isPreview !== true &&
        status === 'published' &&
        Boolean(version) &&
        Boolean(effectiveDate) &&
        sections.length > 0 &&
        !isFalse(terms.published)
    )

    return {
        title: normalizeText(
            hero.title ?? terms.title,
            'Terms & Conditions'
        ),

        eyebrow: normalizeText(
            hero.eyebrow ?? terms.eyebrow
        ),

        description: normalizeText(
            hero.description ??
            terms.description
        ),

        showHero:
            !isObject(terms.hero) ||
            isVisible(terms.hero),

        status,

        version,

        effectiveDate,

        updatedAt: normalizeDate(
            pageState.updatedAt
        ),

        publishedAt: normalizeDate(
            pageState.publishedAt
        ),

        isPublished,

        notice: {
            enabled: isVisible(terms.notice),

            title: normalizeText(
                notice.title
            ),

            description: normalizeText(
                notice.description
            ),
        },

        sections,

        contact: normalizeSupport(
            terms.contact
        ),

        support: normalizeSupport(
            terms.support
        ),

        relatedLinks: normalizeRelatedLinks(
            terms.relatedLinks
        ),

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

            showPrintButton:
                !isFalse(settings.showPrintButton),

            showRelatedLinks:
                !isFalse(settings.showRelatedLinks),

            showContact:
                !isFalse(settings.showContact),

            showSupport:
                !isFalse(settings.showSupport),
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
   ICON COMPONENT

   Static component references avoid the React Compiler
   static-components lint issue.
   ========================================================= */

function TermsIcon({
    name,
    size = 22,
}) {
    const props = {
        size,
        strokeWidth: 1.6,
        'aria-hidden': true,
    }

    switch (name) {
        case 'scale':
            return <Scale {...props} />

        case 'user':
            return <UserRound {...props} />

        case 'shopping':
            return <ShoppingBag {...props} />

        case 'payment':
            return <CreditCard {...props} />

        case 'delivery':
            return <Truck {...props} />

        case 'return':
            return <RotateCcw {...props} />

        case 'book':
            return <BookOpen {...props} />

        case 'wellness':
            return <HeartHandshake {...props} />

        case 'shield':
            return <ShieldCheck {...props} />

        case 'copyright':
            return <Copyright {...props} />

        case 'globe':
            return <Globe {...props} />

        case 'information':
            return <Info {...props} />

        case 'mail':
            return <Mail {...props} />

        case 'check':
            return <CheckCircle2 {...props} />

        default:
            return <FileText {...props} />
    }
}

/* =========================================================
   SHARED COMPONENTS
   ========================================================= */

function TermsAction({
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
                'sue-terms-button',

                secondary
                    ? 'sue-terms-button-secondary'
                    : 'sue-terms-button-primary',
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

function TermsParagraphs({ paragraphs }) {
    if (!paragraphs.length) {
        return null
    }

    return (
        <div className="sue-terms-paragraphs">
            {paragraphs.map((paragraph) => (
                <p key={paragraph.id}>
                    {paragraph.text}
                </p>
            ))}
        </div>
    )
}

function TermsTextList({ items }) {
    if (!items.length) {
        return null
    }

    return (
        <ul className="sue-terms-list">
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

function TermsBreadcrumb({ title }) {
    return (
        <nav
            className="sue-terms-breadcrumb"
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

function TermsMetadata({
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
        <div className="sue-terms-metadata">
            {isPreview && (
                <span className="sue-terms-draft">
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

function TermsHero({
    content,
    isPreview,
}) {
    return (
        <section className="sue-terms-hero">
            <div className="sue-terms-container">
                <div className="sue-terms-hero-inner sue-v2-info-document-hero">
                    <div className="sue-v2-info-hero-copy">
                    {content.showHero && (
                        <div className="sue-terms-hero-icon">
                            <Scale
                                size={43}
                                strokeWidth={1.4}
                                aria-hidden="true"
                            />
                        </div>
                    )}

                    {content.showHero &&
                        content.eyebrow && (
                            <span className="sue-terms-eyebrow">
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
                    <TermsMetadata
                        content={content}
                        isPreview={isPreview}
                    />

                    {content.settings.showPrintButton &&
                        content.isPublished &&
                        !isPreview && (
                            <button
                                type="button"
                                className="sue-terms-print-button"
                                onClick={() => window.print()}
                            >
                                <Printer
                                    size={17}
                                    aria-hidden="true"
                                />

                                Print Terms
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   POLICY NOTICE
   ========================================================= */

function TermsNotice({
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
                'sue-terms-notice',

                isPreview
                    ? 'sue-terms-notice-preview'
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
                        This document is provided for
                        website development and is not
                        an approved or effective set
                        of terms and conditions.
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
   ACTIVE SECTION TRACKING
   ========================================================= */

function useActiveTermsSection(sections) {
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

        function updateSection() {
            frame = null

            let current = ids[0]

            for (const id of ids) {
                const element =
                    document.getElementById(
                        `terms-${id}`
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
                updateSection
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
   TABLE OF CONTENTS
   ========================================================= */

function TermsNavigation({
    sections,
    showNumbers,
    activeSection,
    contact,
}) {
    return (
        <aside className="sue-terms-sidebar">
            <details open className="sue-terms-navigation-panel sue-v2-info-index">
                <summary><List size={20} aria-hidden="true" /> On This Page</summary>

                <nav
                    className="sue-terms-navigation"
                    aria-label="Terms and conditions sections"
                >
                    {sections.map((section, index) => (
                        <a
                            key={section.id}
                            href={`#terms-${section.id}`}
                            className={
                                activeSection === section.id
                                    ? 'is-active'
                                    : ''
                            }
                            aria-current={
                                activeSection === section.id
                                    ? 'location'
                                    : undefined
                            }
                        >
                            {showNumbers && (
                                <span className="sue-terms-nav-number">
                                    {String(
                                        index + 1
                                    ).padStart(2, '0')}
                                </span>
                            )}

                            <span className="sue-terms-nav-label">
                                {section.title}
                            </span>

                            <ChevronRight
                                size={14}
                                aria-hidden="true"
                            />
                        </a>
                    ))}
                </nav>
            </details>

            {contact?.enabled &&
                contact.title && (
                    <div className="sue-terms-sidebar-help">
                        <HeartHandshake
                            size={30}
                            strokeWidth={1.5}
                            aria-hidden="true"
                        />

                        <h3>{contact.title}</h3>

                        {contact.description && (
                            <p>{contact.description}</p>
                        )}

                        <TermsAction
                            action={
                                contact.primaryAction
                            }
                            secondary
                        />
                    </div>
                )}
        </aside>
    )
}

/* =========================================================
   SUBSECTIONS
   ========================================================= */

function TermsSubsections({
    subsections,
}) {
    if (!subsections.length) {
        return null
    }

    return (
        <div className="sue-terms-subsections">
            {subsections.map((subsection) => (
                <div
                    key={subsection.id}
                    className="sue-terms-subsection"
                >
                    <h3>{subsection.title}</h3>

                    <TermsParagraphs
                        paragraphs={
                            subsection.paragraphs
                        }
                    />

                    <TermsTextList
                        items={subsection.items}
                    />
                </div>
            ))}
        </div>
    )
}

/* =========================================================
   TERMS SECTION
   ========================================================= */

function TermsSection({
    section,
    index,
    showNumbers,
}) {
    const sectionId =
        `terms-${section.id}`

    const headingId =
        `${sectionId}-heading`

    return (
        <section
            id={sectionId}
            aria-labelledby={headingId}
            className="sue-terms-section"
        >
            <div className="sue-terms-section-heading">
                <div className="sue-terms-section-icon">
                    <TermsIcon
                        name={section.icon}
                        size={24}
                    />
                </div>

                <h2 id={headingId}>
                    {showNumbers && (
                        <span className="sue-terms-section-number">
                            {index + 1}.
                        </span>
                    )}

                    {section.title}
                </h2>
            </div>

            <div className="sue-terms-section-body">
                {section.description && (
                    <p>{section.description}</p>
                )}

                <TermsParagraphs
                    paragraphs={section.paragraphs}
                />

                <TermsTextList
                    items={section.items}
                />

                <TermsSubsections
                    subsections={
                        section.subsections
                    }
                />

                {section.note && (
                    <div className="sue-terms-section-note">
                        <Info
                            size={19}
                            aria-hidden="true"
                        />

                        <p>{section.note}</p>
                    </div>
                )}

                {section.action && (
                    <div className="sue-terms-section-actions">
                        <TermsAction
                            action={section.action}
                        />
                    </div>
                )}
            </div>
        </section>
    )
}

/* =========================================================
   RELATED POLICIES
   ========================================================= */

function TermsRelatedLinks({ links }) {
    if (!links.length) {
        return null
    }

    return (
        <section className="sue-terms-related">
            <h3>Related Policies</h3>

            <div className="sue-terms-related-links">
                {links.map((link) => (
                    <Link
                        key={link.href}
                        to={link.href}
                    >
                        <span>{link.label}</span>

                        <ArrowRight
                            size={16}
                            aria-hidden="true"
                        />
                    </Link>
                ))}
            </div>
        </section>
    )
}

/* =========================================================
   SUPPORT
   ========================================================= */

function TermsSupport({ content }) {
    if (
        !content?.enabled ||
        !content.title
    ) {
        return null
    }

    return (
        <section className="sue-terms-support">
            <div className="sue-terms-container">
                <div className="sue-terms-support-inner">
                    <HeartHandshake
                        size={40}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />

                    {content.eyebrow && (
                        <span className="sue-terms-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    <h2>{content.title}</h2>

                    {content.description && (
                        <p>{content.description}</p>
                    )}

                    {(content.primaryAction ||
                        content.secondaryAction) && (
                            <div className="sue-terms-actions">
                                <TermsAction
                                    action={
                                        content.primaryAction
                                    }
                                />

                                <TermsAction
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
   EMPTY DEVELOPMENT DOCUMENT
   ========================================================= */

function EmptyTermsPreview() {
    return (
        <div className="sue-terms-empty">
            <FileText
                size={44}
                strokeWidth={1.4}
                aria-hidden="true"
            />

            <h2>Terms Content Pending</h2>

            <p>
                No approved terms and conditions
                have been configured.
            </p>

            <p>
                Published terms will appear here
                once they have been reviewed and
                made available.
            </p>
        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function TermsLoading() {
    return (
        <div
            className="sue-terms-state"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                size={37}
                className="sue-terms-spinner"
                aria-hidden="true"
            />

            <h1>Loading Terms & Conditions</h1>

            <p>Please wait a moment.</p>
        </div>
    )
}

/* =========================================================
   ERROR STATE
   ========================================================= */

function TermsError({
    error,
    onRetry,
}) {
    return (
        <div
            className="sue-terms-state"
            role="status"
        >
            <AlertCircle
                size={40}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <h1>Terms & Conditions Unavailable</h1>

            <p>
                {error ||
                    'No effective published terms are currently available.'}
            </p>

            <div className="sue-terms-actions">
                {onRetry && (
                    <button
                        type="button"
                        className="sue-terms-button sue-terms-button-primary"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={17}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}

                <TermsAction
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
   MAIN TERMS PAGE
   ========================================================= */

export default function TermsPage({
    content: providedContent,
    enabled = true,
}) {
    const pageState = useLegalPageContent(
        'terms',
        {
            enabled,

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

    const content = normalizeTerms(
        pageState
    )

    const isPreview = (
        PREVIEW_ENABLED &&
        (
            pageState.isPreview === true ||
            pageState.isMock === true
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
        useActiveTermsSection(
            canDisplay
                ? content.sections
                : []
        )

    const canIndex = Boolean(
        seoConfig.indexingEnabled &&
        canDisplay &&
        !isPreview &&
        content?.isPublished === true &&
        pageState.seo?.robots?.index !== false
    )

    usePageSeo(
        {
            ...pageState.seo,

            title:
                pageState.seo?.title ||
                'Terms & Conditions | SUE',

            robots: {
                ...pageState.seo?.robots,

                index: canIndex,

                follow: Boolean(
                    canDisplay &&
                    !isPreview &&
                    pageState.seo?.robots?.follow !== false
                ),
            },
        },
        {
            enabled: true,

            noIndex: !canIndex,
        }
    )

    if (isLoading) {
        return (
            <div className="sue-terms-page">
                <TermsLoading />
            </div>
        )
    }

    if (!canDisplay) {
        return (
            <div className="sue-terms-page">
                <TermsError
                    error={
                        pageState.errorMessage ||
                        'Approved terms and conditions are not currently available.'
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

    const showSupport = (
        content.settings.showSupport &&
        content.support.enabled
    )

    return (
        <div
            className={[
                'sue-terms-page',
                'sue-v2-info sue-v2-document',

                isPreview
                    ? 'sue-terms-page-preview'
                    : '',
            ].filter(Boolean).join(' ')}
            aria-busy={pageState.isFetching}
        >
            {content.settings.showBreadcrumb && (
                <div className="sue-terms-container">
                    <TermsBreadcrumb
                        title={content.title}
                    />
                </div>
            )}

            <TermsHero
                content={content}
                isPreview={isPreview}
            />

            <div className="sue-terms-main">
                <div className="sue-terms-container">
                    <div
                        className={[
                            'sue-terms-main-grid',

                            !showNavigation
                                ? 'sue-terms-main-single'
                                : '',
                        ].filter(Boolean).join(' ')}
                    >
                        {showNavigation && (
                            <TermsNavigation
                                sections={
                                    content.sections
                                }
                                showNumbers={
                                    showNumbers
                                }
                                activeSection={
                                    activeSection
                                }
                                contact={
                                    showContact
                                        ? content.contact
                                        : null
                                }
                            />
                        )}

                        <div className="sue-terms-content">
                            <TermsNotice
                                notice={content.notice}
                                isPreview={isPreview}
                            />

                            {content.sections.length > 0 ? (
                                <article
                                    className="sue-terms-document"
                                    aria-label={content.title}
                                >
                                    {content.sections.map(
                                        (section, index) => (
                                            <TermsSection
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
                            ) : (
                                <EmptyTermsPreview />
                            )}

                            {content.settings.showRelatedLinks && (
                                <TermsRelatedLinks
                                    links={
                                        content.relatedLinks
                                    }
                                />
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {!showNavigation && showContact && (
                <TermsSupport
                    content={content.contact}
                />
            )}

            {showSupport && (
                <TermsSupport
                    content={content.support}
                />
            )}
        </div>
    )
}