import {
    useId,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    ChevronRight,
    ChevronDown,
    Truck,
    Package,
    MapPin,
    Clock3,
    Wallet,
    RotateCcw,
    CheckCircle2,
    CircleX,
    CircleHelp,
    ClipboardList,
    ShoppingBag,
    MessageCircle,
    AlertCircle,
    LoaderCircle,
    RefreshCw,
    Store,
    CreditCard,
    Info,
} from 'lucide-react'

import {
    usePageContent,
} from '../../hooks/usePageContent.js'



import './DeliveryReturnsPage.css'
import './EditorialInformation.css'

/* =========================================================
   DEFAULT DEVELOPMENT CONTENT
   ========================================================= */

/* =========================================================
   CONFIGURATION
   ========================================================= */

const SECTION_KEYS = [
    'hero',
    'notice',
    'delivery',
    'coverage',
    'charges',
    'tracking',
    'returns',
    'returnProcess',
    'refunds',
    'faq',
    'support',
]

const NAVIGATION_ITEMS = [
    {
        key: 'delivery',
        id: 'delivery-options',
        label: 'Delivery Options',
        icon: 'truck',
    },
    {
        key: 'coverage',
        id: 'delivery-coverage',
        label: 'Delivery Coverage',
        icon: 'location',
    },
    {
        key: 'charges',
        id: 'delivery-charges',
        label: 'Delivery Charges',
        icon: 'wallet',
    },
    {
        key: 'tracking',
        id: 'order-tracking',
        label: 'Order Tracking',
        icon: 'package',
    },
    {
        key: 'returns',
        id: 'returns',
        label: 'Returns & Exchanges',
        icon: 'return',
    },
    {
        key: 'returnProcess',
        id: 'return-process',
        label: 'Return Process',
        icon: 'clipboard',
    },
    {
        key: 'refunds',
        id: 'refunds',
        label: 'Refunds',
        icon: 'payment',
    },
    {
        key: 'faq',
        id: 'common-questions',
        label: 'Common Questions',
        icon: 'help',
    },
]

const ICONS = new Map([
    ['truck', Truck],
    ['package', Package],
    ['location', MapPin],
    ['clock', Clock3],
    ['wallet', Wallet],
    ['return', RotateCcw],
    ['check', CheckCircle2],
    ['exclude', CircleX],
    ['help', CircleHelp],
    ['clipboard', ClipboardList],
    ['shopping', ShoppingBag],
    ['message', MessageCircle],
    ['store', Store],
    ['payment', CreditCard],
    ['user', ShoppingBag],
    ['information', Info],
])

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
        ? value.trim()
        : fallback
}

function normalizeId(value, fallback = '') {
    const id = String(value ?? '').trim()

    return /^[a-zA-Z0-9_-]{1,128}$/.test(id)
        ? id
        : fallback
}

function normalizeNumber(value) {
    if (
        value === null ||
        value === undefined ||
        typeof value === 'boolean' ||
        !['number', 'string'].includes(typeof value) ||
        (
            typeof value === 'string' &&
            !value.trim()
        )
    ) {
        return null
    }

    const number = Number(value)

    return Number.isFinite(number) && number >= 0
        ? number
        : null
}

function normalizeDays(value) {
    const days = normalizeNumber(value)

    return days !== null &&
        Number.isInteger(days)
        ? days
        : null
}

function normalizeCurrency(value, fallback = 'KES') {
    const currency = normalizeText(value)
        .toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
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

    return path
}

function normalizeAction(value) {
    if (!isObject(value)) {
        return null
    }

    const label = normalizeText(value.label)
    const href = normalizePath(value.href)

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
        .filter(isObject)
        .filter(
            (item) =>
                item.enabled !== false &&
                item.visible !== false &&
                item.published !== false
        )
        .map((item, index) => ({
            ...item,

            id: normalizeId(
                item.id ?? item.code,
                `item-${index}`
            ),

            sortOrder:
                normalizeNumber(item.sortOrder) ??
                index,
        }))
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

function normalizeTextItems(value) {
    if (!Array.isArray(value)) {
        return []
    }

    return normalizeItems(
        value.map((item, index) => {
            if (typeof item === 'string') {
                return {
                    id: `text-${index}`,
                    text: item,
                }
            }

            return item
        })
    )
        .map((item) => ({
            id: item.id,

            text: normalizeText(
                item.text ??
                item.description ??
                item.label ??
                item.title
            ),
        }))
        .filter((item) => item.text)
}

function normalizeDeliveryMethods(value, currency) {
    return normalizeItems(value)
        .map((item) => {
            const minimumDays = normalizeDays(
                item.minimumDays ??
                item.minimumDeliveryDays
            )

            const maximumDays = normalizeDays(
                item.maximumDays ??
                item.maximumDeliveryDays
            )

            const validRange = (
                minimumDays === null ||
                maximumDays === null ||
                maximumDays >= minimumDays
            )

            return {
                id: item.id,

                name: normalizeText(
                    item.name ?? item.title
                ),

                description: normalizeText(
                    item.description
                ),

                icon: normalizeText(
                    item.icon,
                    item.type === 'pickup'
                        ? 'store'
                        : 'truck'
                ),

                provider: normalizeText(
                    item.provider
                ),

                price: normalizeNumber(
                    item.price ?? item.fee
                ),

                currency: normalizeCurrency(
                    item.currency,
                    currency
                ),

                minimumDays: validRange
                    ? minimumDays
                    : null,

                maximumDays: validRange
                    ? maximumDays
                    : null,

                estimatedDelivery: normalizeText(
                    item.estimatedDelivery
                ),

                available: item.available === true,

                note: normalizeText(item.note),
            }
        })
        .filter((item) => item.name)
}

function normalizeCoverageAreas(value) {
    return normalizeItems(value)
        .map((item) => ({
            id: item.id,

            name: normalizeText(
                item.name ?? item.title
            ),

            description: normalizeText(
                item.description
            ),

            available: item.available === true,

            locations: normalizeTextItems(
                item.locations
            ),

            note: normalizeText(item.note),
        }))
        .filter((item) => item.name)
}

function normalizeCharges(value, currency) {
    return normalizeItems(value)
        .map((item) => ({
            id: item.id,

            location: normalizeText(
                item.location ??
                item.area ??
                item.name
            ),

            method: normalizeText(
                item.method
            ),

            price: normalizeNumber(
                item.price ?? item.fee
            ),

            currency: normalizeCurrency(
                item.currency,
                currency
            ),

            priceLabel: normalizeText(
                item.priceLabel
            ),

            estimatedDelivery: normalizeText(
                item.estimatedDelivery
            ),

            note: normalizeText(item.note),
        }))
        .filter((item) => item.location)
}

function normalizeSteps(value) {
    return normalizeItems(value)
        .map((item) => ({
            id: item.id,

            title: normalizeText(
                item.title ?? item.name
            ),

            description: normalizeText(
                item.description
            ),

            icon: normalizeText(
                item.icon,
                'clipboard'
            ),
        }))
        .filter((item) => item.title)
}

function normalizeQuestions(value) {
    return normalizeItems(value)
        .map((item) => ({
            id: item.id,

            question: normalizeText(
                item.question ?? item.title
            ),

            answer: normalizeText(
                item.answer ?? item.description
            ),

            action: normalizeAction(item.action),
        }))
        .filter(
            (item) =>
                item.question && item.answer
        )
}

/* =========================================================
   CONTENT NORMALIZATION
   ========================================================= */

function normalizeSection(section) {
    return {
        ...section,

        enabled: section.enabled === true,

        eyebrow: normalizeText(section.eyebrow),

        title: normalizeText(section.title),

        description: normalizeText(
            section.description
        ),

        note: normalizeText(section.note),

        action: normalizeAction(section.action),
    }
}

function normalizeDeliveryReturnsContent(pageState) {
    if (!pageState?.content) {
        return null
    }

    const source = pageState.content

    const result = {
        seo: pageState.seo ?? {},
    }

    const sections = new Map(
        pageState.visibleSections.map(
            (section) => [
                section.key,
                section,
            ]
        )
    )

    for (const key of SECTION_KEYS) {
        const section = sections.get(key)

        result[key] = normalizeSection(
            section
                ? {
                    ...section.content,

                    enabled: true,

                    sortOrder: section.sortOrder,
                }
                : {
                    enabled: false,
                }
        )
    }

    const currency = normalizeCurrency(
        result.charges.currency ??
        source.currency
    )

    result.delivery.methods =
        normalizeDeliveryMethods(
            result.delivery.methods,
            currency
        )

    result.coverage.areas =
        normalizeCoverageAreas(
            result.coverage.areas
        )

    result.charges.currency = currency

    result.charges.items =
        normalizeCharges(
            result.charges.items,
            currency
        )

    result.tracking.steps =
        normalizeSteps(
            result.tracking.steps
        )

    result.returns.returnWindowDays =
        normalizeDays(
            result.returns.returnWindowDays
        )

    result.returns.conditions =
        normalizeTextItems(
            result.returns.conditions
        )

    result.returns.exclusions =
        normalizeTextItems(
            result.returns.exclusions
        )

    result.returnProcess.steps =
        normalizeSteps(
            result.returnProcess.steps
        )

    result.refunds.processingDays =
        normalizeDays(
            result.refunds.processingDays
        )

    result.refunds.methods =
        normalizeTextItems(
            result.refunds.methods
        )

    result.refunds.conditions =
        normalizeTextItems(
            result.refunds.conditions
        )

    result.faq.items =
        normalizeQuestions(
            result.faq.items
        )

    result.support.primaryAction =
        normalizeAction(
            result.support.primaryAction
        )

    result.support.secondaryAction =
        normalizeAction(
            result.support.secondaryAction
        )

    const settings =
        pageState.settings ?? {}

    result.settings = {
        showSectionNavigation:
            settings.showSectionNavigation !== false,

        showPreviewNotice:
            settings.showPreviewNotice !== false,
    }

    result.updatedAt = normalizeText(
        pageState.metadata?.updatedAt ??
        source.updatedAt ??
        source.lastUpdated
    )

    result.sectionOrder =
        pageState.visibleSections
            .map((section) => section.key)
            .filter((key) =>
                SECTION_KEYS.includes(key)
            )

    return result
}
function hasVisibleContent(content) {
    return SECTION_KEYS.some(
        (key) =>
            content?.[key]?.enabled === true
    )
}

/* =========================================================
   FORMATTING HELPERS
   ========================================================= */

function formatCurrency(value, currency = 'KES') {
    if (value === null) {
        return 'Calculated when available'
    }

    try {
        return new Intl.NumberFormat(
            'en-KE',
            {
                style: 'currency',
                currency,
                maximumFractionDigits: 2,
            }
        ).format(value)
    } catch {
        return `${currency} ${value.toFixed(2)}`
    }
}

function formatDays(value) {
    if (value === null) {
        return ''
    }

    return `${value} ${value === 1 ? 'day' : 'days'}`
}

function formatDeliveryPeriod(method) {
    if (method.estimatedDelivery) {
        return method.estimatedDelivery
    }

    const {
        minimumDays,
        maximumDays,
    } = method

    if (
        minimumDays !== null &&
        maximumDays !== null
    ) {
        return minimumDays === maximumDays
            ? formatDays(minimumDays)
            : `${minimumDays}â€“${maximumDays} days`
    }

    if (minimumDays !== null) {
        return `From ${formatDays(minimumDays)}`
    }

    if (maximumDays !== null) {
        return `Up to ${formatDays(maximumDays)}`
    }

    return 'To be confirmed'
}

function formatDate(value) {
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
   CONTENT LOADING
   ========================================================= */

/* =========================================================
   SHARED COMPONENTS
   ========================================================= */

function DeliveryIcon({
    name,
    size = 23,
    className = '',
}) {
    const Icon = ICONS.get(name) ?? Package

    return (
        <Icon
            size={size}
            strokeWidth={1.6}
            className={className}
            aria-hidden="true"
        />
    )
}

function DeliveryAction({
    action,
    secondary = false,
}) {
    if (!action?.href || !action?.label) {
        return null
    }

    return (
        <Link
            to={action.href}
            className={[
                'sue-dr-button',
                secondary
                    ? 'sue-dr-button-secondary'
                    : 'sue-dr-button-primary',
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

function SectionHeading({
    content,
    icon,
}) {
    return (
        <div className="sue-dr-section-heading">
            {icon && (
                <div className="sue-dr-section-icon">
                    <DeliveryIcon
                        name={icon}
                        size={25}
                    />
                </div>
            )}

            <div className="sue-dr-heading-content">
                {content.eyebrow && (
                    <span className="sue-dr-eyebrow">
                        {content.eyebrow}
                    </span>
                )}

                {content.title && (
                    <h2>{content.title}</h2>
                )}

                {content.description && (
                    <p>{content.description}</p>
                )}
            </div>
        </div>
    )
}

function InformationNote({
    children,
    warning = false,
}) {
    if (!children) {
        return null
    }

    return (
        <div
            className={[
                'sue-dr-note',
                warning
                    ? 'sue-dr-note-warning'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            {warning ? (
                <AlertCircle
                    size={20}
                    aria-hidden="true"
                />
            ) : (
                <Info
                    size={20}
                    aria-hidden="true"
                />
            )}

            <div>{children}</div>
        </div>
    )
}

function EmptyInformation({ message }) {
    return (
        <div className="sue-dr-empty">
            <CircleHelp
                size={26}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <p>{message}</p>
        </div>
    )
}

function TextItems({
    items,
    excluded = false,
}) {
    if (!items?.length) {
        return null
    }

    const Icon = excluded
        ? CircleX
        : CheckCircle2

    return (
        <ul
            className={[
                'sue-dr-text-list',
                excluded
                    ? 'sue-dr-text-list-excluded'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            {items.map((item) => (
                <li key={item.id}>
                    <Icon
                        size={19}
                        strokeWidth={1.7}
                        aria-hidden="true"
                    />

                    <span>{item.text}</span>
                </li>
            ))}
        </ul>
    )
}

/* =========================================================
   BREADCRUMB
   ========================================================= */

function DeliveryBreadcrumb() {
    return (
        <nav
            className="sue-dr-breadcrumb"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                Delivery & Returns
            </span>
        </nav>
    )
}

/* =========================================================
   HERO
   ========================================================= */

function DeliveryHero({
    content,
    updatedAt,
}) {
    const lastUpdated = formatDate(updatedAt)

    return (
        <section className="sue-dr-hero">
            <div className="sue-dr-container">
                <div className="sue-dr-hero-inner sue-v2-info-document-hero">
                    <div className="sue-v2-info-hero-copy">
                    {content.enabled && (
                        <>
                            <div className="sue-dr-hero-icon">
                                <Truck
                                    size={39}
                                    strokeWidth={1.4}
                                    aria-hidden="true"
                                />
                            </div>

                            {content.eyebrow && (
                                <span className="sue-dr-eyebrow">
                                    {content.eyebrow}
                                </span>
                            )}
                        </>
                    )}

                    <h1>
                        {content.title ||
                            'Delivery & Returns'}
                    </h1>

                    {content.enabled &&
                        content.description && (
                            <p>{content.description}</p>
                        )}

                    </div>
                    {lastUpdated && (
                        <div className="sue-dr-updated">
                            <Clock3
                                size={15}
                                aria-hidden="true"
                            />

                            Last updated: {lastUpdated}
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   SECTION NAVIGATION
   ========================================================= */

function SectionNavigation({ content }) {
    const items = content.sectionOrder
        .map((key) =>
            NAVIGATION_ITEMS.find(
                (item) => item.key === key
            )
        )
        .filter(Boolean)
        .filter(
            (item) =>
                content[item.key]?.enabled === true
        )
        .map((item) => ({
            ...item,

            label:
                content[item.key]?.title ||
                item.label,
        }))

    if (!items.length) {
        return null
    }

    return (
        <aside className="sue-dr-sidebar">
            <details open className="sue-dr-navigation-panel sue-v2-info-index">
                <summary>On This Page</summary>

                <nav
                    className="sue-dr-navigation"
                    aria-label="Page sections"
                >
                    {items.map((item) => (
                        <a
                            key={item.id}
                            href={`#${item.id}`}
                        >
                            <DeliveryIcon
                                name={item.icon}
                                size={18}
                            />

                            <span>{item.label}</span>

                            <ChevronRight
                                size={14}
                                aria-hidden="true"
                            />
                        </a>
                    ))}
                </nav>
            </details>

            <div className="sue-dr-sidebar-support">
                <MessageCircle
                    size={30}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />

                <h3>Need assistance?</h3>

                <p>
                    Explore our customer support
                    and enquiry options.
                </p>

                <DeliveryAction
                    action={{
                        label: 'Contact Us',
                        href: '/contact',
                    }}
                    secondary
                />
            </div>
        </aside>
    )
}

/* =========================================================
   GENERAL NOTICE
   ========================================================= */

function DeliveryNotice({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <InformationNote
            warning={content.type === 'warning'}
        >
            {content.title && (
                <strong>{content.title}</strong>
            )}

            {content.description && (
                <p>{content.description}</p>
            )}
        </InformationNote>
    )
}

/* =========================================================
   DELIVERY METHODS
   ========================================================= */

function DeliveryMethodCard({ method }) {
    return (
        <article className="sue-dr-method-card">
            <div className="sue-dr-method-top">
                <div className="sue-dr-card-icon">
                    <DeliveryIcon
                        name={method.icon}
                        size={27}
                    />
                </div>

                <span
                    className={[
                        'sue-dr-status',
                        method.available
                            ? 'sue-dr-status-available'
                            : 'sue-dr-status-unavailable',
                    ].join(' ')}
                >
                    {method.available
                        ? 'Available'
                        : 'Unavailable'}
                </span>
            </div>

            <h3>{method.name}</h3>

            {method.description && (
                <p>{method.description}</p>
            )}

            <dl className="sue-dr-method-details">
                {method.provider && (
                    <div>
                        <dt>Provider</dt>

                        <dd>{method.provider}</dd>
                    </div>
                )}

                <div>
                    <dt>
                        <Wallet
                            size={16}
                            aria-hidden="true"
                        />

                        Delivery fee
                    </dt>

                    <dd>
                        {formatCurrency(
                            method.price,
                            method.currency
                        )}
                    </dd>
                </div>

                <div>
                    <dt>
                        <Clock3
                            size={16}
                            aria-hidden="true"
                        />

                        Estimated delivery
                    </dt>

                    <dd>
                        {formatDeliveryPeriod(method)}
                    </dd>
                </div>
            </dl>

            {method.note && (
                <small>{method.note}</small>
            )}
        </article>
    )
}

function DeliveryMethods({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <section
            id="delivery-options"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="truck"
            />

            {content.methods.length ? (
                <div className="sue-dr-card-grid">
                    {content.methods.map((method) => (
                        <DeliveryMethodCard
                            key={method.id}
                            method={method}
                        />
                    ))}
                </div>
            ) : (
                <EmptyInformation
                    message="Confirmed delivery methods will be published when they become available."
                />
            )}

            <InformationNote>
                {content.note}
            </InformationNote>
        </section>
    )
}

/* =========================================================
   DELIVERY COVERAGE
   ========================================================= */

function CoverageCard({ area }) {
    return (
        <article className="sue-dr-coverage-card">
            <div className="sue-dr-coverage-heading">
                <MapPin
                    size={22}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />

                <h3>{area.name}</h3>
            </div>

            <span
                className={[
                    'sue-dr-status',
                    area.available
                        ? 'sue-dr-status-available'
                        : 'sue-dr-status-unavailable',
                ].join(' ')}
            >
                {area.available
                    ? 'Supported'
                    : 'Not currently supported'}
            </span>

            {area.description && (
                <p>{area.description}</p>
            )}

            <TextItems items={area.locations} />

            {area.note && (
                <small>{area.note}</small>
            )}
        </article>
    )
}

function DeliveryCoverage({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <section
            id="delivery-coverage"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="location"
            />

            {content.areas.length ? (
                <div className="sue-dr-card-grid">
                    {content.areas.map((area) => (
                        <CoverageCard
                            key={area.id}
                            area={area}
                        />
                    ))}
                </div>
            ) : (
                <EmptyInformation
                    message="Delivery coverage areas have not yet been published."
                />
            )}

            <InformationNote>
                {content.note}
            </InformationNote>
        </section>
    )
}

/* =========================================================
   DELIVERY CHARGES
   ========================================================= */

function DeliveryCharges({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <section
            id="delivery-charges"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="wallet"
            />

            {content.items.length ? (
                <div
                    className="sue-dr-table-wrapper"
                    role="region"
                    aria-label="Delivery charges"
                    tabIndex={0}
                >
                    <table className="sue-dr-table">
                        <caption className="sue-dr-sr-only">
                            Published delivery charges
                        </caption>

                        <thead>
                            <tr>
                                <th scope="col">
                                    Location
                                </th>

                                <th scope="col">
                                    Delivery Method
                                </th>

                                <th scope="col">
                                    Charge
                                </th>

                                <th scope="col">
                                    Estimated Delivery
                                </th>
                            </tr>
                        </thead>

                        <tbody>
                            {content.items.map((item) => (
                                <tr key={item.id}>
                                    <th scope="row">
                                        {item.location}

                                        {item.note && (
                                            <small>
                                                {item.note}
                                            </small>
                                        )}
                                    </th>

                                    <td>
                                        {item.method ||
                                            'To be confirmed'}
                                    </td>

                                    <td className="sue-dr-table-price">
                                        {item.priceLabel ||
                                            formatCurrency(
                                                item.price,
                                                item.currency
                                            )}
                                    </td>

                                    <td>
                                        {item.estimatedDelivery ||
                                            'To be confirmed'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <EmptyInformation
                    message="Confirmed delivery charges are not currently available."
                />
            )}

            <InformationNote>
                {content.note}
            </InformationNote>
        </section>
    )
}

/* =========================================================
   PROCESS STEPS
   ========================================================= */

function ProcessSteps({ steps }) {
    if (!steps.length) {
        return null
    }

    return (
        <ol className="sue-dr-process">
            {steps.map((step, index) => (
                <li
                    key={step.id}
                    className="sue-dr-process-step"
                >
                    <div className="sue-dr-step-number">
                        {index + 1}
                    </div>

                    <div className="sue-dr-step-content">
                        <div className="sue-dr-step-heading">
                            <DeliveryIcon
                                name={step.icon}
                                size={21}
                            />

                            <h3>{step.title}</h3>
                        </div>

                        {step.description && (
                            <p>{step.description}</p>
                        )}
                    </div>
                </li>
            ))}
        </ol>
    )
}

/* =========================================================
   ORDER TRACKING
   ========================================================= */

function OrderTrackingInformation({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <section
            id="order-tracking"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="package"
            />

            <ProcessSteps steps={content.steps} />

            <InformationNote>
                {content.note}
            </InformationNote>

            {content.action && (
                <div className="sue-dr-panel-actions">
                    <DeliveryAction
                        action={content.action}
                    />
                </div>
            )}
        </section>
    )
}

/* =========================================================
   RETURNS POLICY
   ========================================================= */

function ReturnsInformation({ content }) {
    if (!content.enabled) {
        return null
    }

    const hasConditions =
        content.conditions.length > 0

    const hasExclusions =
        content.exclusions.length > 0

    return (
        <section
            id="returns"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="return"
            />

            {content.returnWindowDays !== null && (
                <div className="sue-dr-highlight">
                    <Clock3
                        size={28}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />

                    <div>
                        <strong>
                            {formatDays(
                                content.returnWindowDays
                            )}
                        </strong>

                        <span>
                            Published return request period
                        </span>
                    </div>
                </div>
            )}

            {(hasConditions || hasExclusions) ? (
                <div className="sue-dr-policy-grid">
                    {hasConditions && (
                        <div className="sue-dr-policy-card">
                            <div className="sue-dr-policy-heading">
                                <CheckCircle2
                                    size={23}
                                    aria-hidden="true"
                                />

                                <h3>
                                    Return Requirements
                                </h3>
                            </div>

                            <TextItems
                                items={content.conditions}
                            />
                        </div>
                    )}

                    {hasExclusions && (
                        <div className="sue-dr-policy-card">
                            <div className="sue-dr-policy-heading sue-dr-policy-heading-excluded">
                                <CircleX
                                    size={23}
                                    aria-hidden="true"
                                />

                                <h3>
                                    Return Exclusions
                                </h3>
                            </div>

                            <TextItems
                                items={content.exclusions}
                                excluded
                            />
                        </div>
                    )}
                </div>
            ) : (
                <EmptyInformation
                    message="Detailed return eligibility and conditions have not yet been published."
                />
            )}

            <InformationNote>
                {content.note}
            </InformationNote>
        </section>
    )
}

/* =========================================================
   RETURN PROCESS
   ========================================================= */

function ReturnProcess({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <section
            id="return-process"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="clipboard"
            />

            <ProcessSteps steps={content.steps} />

            <InformationNote>
                {content.note}
            </InformationNote>

            {content.action && (
                <div className="sue-dr-panel-actions">
                    <DeliveryAction
                        action={content.action}
                    />
                </div>
            )}
        </section>
    )
}

/* =========================================================
   REFUNDS
   ========================================================= */

function RefundInformation({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <section
            id="refunds"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="payment"
            />

            {content.processingDays !== null && (
                <div className="sue-dr-highlight">
                    <Clock3
                        size={28}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />

                    <div>
                        <strong>
                            {formatDays(
                                content.processingDays
                            )}
                        </strong>

                        <span>
                            Published refund processing period
                        </span>
                    </div>
                </div>
            )}

            {content.methods.length > 0 && (
                <div className="sue-dr-refund-group">
                    <h3>Refund Methods</h3>

                    <TextItems
                        items={content.methods}
                    />
                </div>
            )}

            {content.conditions.length > 0 && (
                <div className="sue-dr-refund-group">
                    <h3>Refund Conditions</h3>

                    <TextItems
                        items={content.conditions}
                    />
                </div>
            )}

            {!content.methods.length &&
                !content.conditions.length &&
                content.processingDays === null && (
                    <EmptyInformation
                        message="Detailed refund information will be published once confirmed."
                    />
                )}

            <InformationNote>
                {content.note}
            </InformationNote>
        </section>
    )
}

/* =========================================================
   FAQ ACCORDION
   ========================================================= */

function DeliveryQuestion({
    item,
    expanded,
    onToggle,
}) {
    const id = useId()

    const buttonId = `${id}-button`
    const answerId = `${id}-answer`

    return (
        <article
            className={[
                'sue-dr-question',
                expanded
                    ? 'sue-dr-question-expanded'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            <h3>
                <button
                    id={buttonId}
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={answerId}
                    onClick={onToggle}
                >
                    <span>{item.question}</span>

                    <ChevronDown
                        size={20}
                        aria-hidden="true"
                    />
                </button>
            </h3>

            <div
                id={answerId}
                aria-labelledby={buttonId}
                className="sue-dr-question-answer"
                hidden={!expanded}
            >
                <p>{item.answer}</p>

                {item.action && (
                    <Link
                        to={item.action.href}
                        className="sue-dr-inline-link"
                    >
                        {item.action.label}

                        <ArrowRight
                            size={15}
                            aria-hidden="true"
                        />
                    </Link>
                )}
            </div>
        </article>
    )
}

function DeliveryFAQ({ content }) {
    const [expandedId, setExpandedId] =
        useState(null)

    if (!content.enabled) {
        return null
    }

    return (
        <section
            id="common-questions"
            className="sue-dr-panel"
        >
            <SectionHeading
                content={content}
                icon="help"
            />

            {content.items.length ? (
                <div className="sue-dr-question-list">
                    {content.items.map((item) => (
                        <DeliveryQuestion
                            key={item.id}
                            item={item}
                            expanded={
                                expandedId === item.id
                            }
                            onToggle={() => {
                                setExpandedId(
                                    (previous) =>
                                        previous === item.id
                                            ? null
                                            : item.id
                                )
                            }}
                        />
                    ))}
                </div>
            ) : (
                <EmptyInformation
                    message="No delivery-related questions have been published."
                />
            )}

            <div className="sue-dr-panel-actions">
                <DeliveryAction
                    action={{
                        label: 'View All FAQs',
                        href: '/faq',
                    }}
                    secondary
                />
            </div>
        </section>
    )
}

/* =========================================================
   SUPPORT SECTION
   ========================================================= */

function DeliverySupport({ content }) {
    if (!content.enabled) {
        return null
    }

    return (
        <section className="sue-dr-support">
            <div className="sue-dr-container">
                <div className="sue-dr-support-inner">
                    <MessageCircle
                        size={38}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />

                    {content.eyebrow && (
                        <span className="sue-dr-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    {content.title && (
                        <h2>{content.title}</h2>
                    )}

                    {content.description && (
                        <p>{content.description}</p>
                    )}

                    <div className="sue-dr-actions">
                        <DeliveryAction
                            action={content.primaryAction}
                        />

                        <DeliveryAction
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
   LOADING AND ERROR STATES
   ========================================================= */

function DeliveryLoading() {
    return (
        <div
            className="sue-dr-state"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                size={36}
                className="sue-dr-spinner"
                aria-hidden="true"
            />

            <h1>Loading Delivery Information</h1>

            <p>Please wait a moment.</p>
        </div>
    )
}

function DeliveryError({
    error,
    onRetry,
}) {
    return (
        <div
            className="sue-dr-state"
            role="status"
        >
            <AlertCircle
                size={38}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <h1>Information unavailable</h1>

            <p>
                {error ||
                    'Delivery and returns information could not be loaded.'}
            </p>

            <div className="sue-dr-actions">
                <button
                    type="button"
                    className="sue-dr-button sue-dr-button-primary"
                    onClick={onRetry}
                >
                    <RefreshCw
                        size={17}
                        aria-hidden="true"
                    />

                    Try Again
                </button>

                <DeliveryAction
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
   MAIN DELIVERY AND RETURNS PAGE
   ========================================================= */

/* =========================================================
   SECTION RENDERING
   ========================================================= */

function DeliveryContentSection({
    sectionKey,
    content,
}) {
    if (!content?.enabled) {
        return null
    }

    switch (sectionKey) {
        case 'notice':
            return (
                <DeliveryNotice content={content} />
            )

        case 'delivery':
            return (
                <DeliveryMethods content={content} />
            )

        case 'coverage':
            return (
                <DeliveryCoverage content={content} />
            )

        case 'charges':
            return (
                <DeliveryCharges content={content} />
            )

        case 'tracking':
            return (
                <OrderTrackingInformation
                    content={content}
                />
            )

        case 'returns':
            return (
                <ReturnsInformation
                    content={content}
                />
            )

        case 'returnProcess':
            return (
                <ReturnProcess content={content} />
            )

        case 'refunds':
            return (
                <RefundInformation
                    content={content}
                />
            )

        case 'faq':
            return (
                <DeliveryFAQ content={content} />
            )

        default:
            return null
    }
}

/* =========================================================
   MAIN DELIVERY AND RETURNS PAGE
   ========================================================= */

export default function DeliveryReturnsPage({
    content: providedContent,
}) {
    const pageState = usePageContent(
        'delivery-returns',
        {
            content: providedContent,

            applySeo: true,

            allowFallback: false,

            keepPreviousContent: false,

            refreshOnReconnect: true,

            refreshOnFocus: true,
        }
    )

    const content =
        normalizeDeliveryReturnsContent(
            pageState
        )

    const isPreview =
        pageState.isPreview ||
        pageState.isMock

    if (
        pageState.isLoading ||
        pageState.isRefreshing
    ) {
        return (
            <div className="sue-dr-page">
                <DeliveryLoading />
            </div>
        )
    }

    if (
        !pageState.enabled ||
        pageState.isUnavailable ||
        pageState.hasError ||
        !content ||
        !hasVisibleContent(content)
    ) {
        return (
            <div className="sue-dr-page">
                <DeliveryError
                    error={
                        pageState.errorMessage ||
                        'Delivery and returns information is currently unavailable.'
                    }
                    onRetry={pageState.retry}
                />
            </div>
        )
    }

    const bodySections =
        content.sectionOrder.filter(
            (key) =>
                key !== 'hero' &&
                key !== 'support'
        )

    const showNavigation = (
        content.settings.showSectionNavigation &&
        NAVIGATION_ITEMS.some(
            (item) =>
                content[item.key]?.enabled === true
        )
    )

    return (
        <div
            className="sue-dr-page sue-v2-info sue-v2-document"
            aria-busy={pageState.isFetching}
        >
            <div className="sue-dr-container">
                <DeliveryBreadcrumb />
            </div>

            {isPreview && (
                <div
                    className="sue-dr-preview-notice"
                    role="status"
                >
                    Development preview. This content
                    does not represent a confirmed
                    business policy.
                </div>
            )}

            {content.hero.enabled ? (
                <DeliveryHero
                    content={content.hero}
                    updatedAt={content.updatedAt}
                />
            ) : (
                <h1 className="sue-dr-sr-only">
                    Delivery & Returns
                </h1>
            )}

            {bodySections.length > 0 && (
                <div className="sue-dr-main">
                    <div className="sue-dr-container">
                        <div
                            className={[
                                'sue-dr-main-grid',

                                !showNavigation
                                    ? 'sue-dr-main-single'
                                    : '',
                            ].filter(Boolean).join(' ')}
                        >
                            {showNavigation && (
                                <SectionNavigation
                                    content={content}
                                />
                            )}

                            <div className="sue-dr-content">
                                {bodySections.map(
                                    (key) => (
                                        <DeliveryContentSection
                                            key={key}
                                            sectionKey={key}
                                            content={content[key]}
                                        />
                                    )
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {content.support.enabled && (
                <DeliverySupport
                    content={content.support}
                />
            )}
        </div>
    )
}
