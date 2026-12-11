import {
    useSupportOverview,
} from './useSupport.js'

import {
    formatSupportCount,
} from './support.utils.js'

import './SupportOverview.css'

/* =========================================================
   SUPPORT OVERVIEW ICONS
========================================================= */

function OverviewIcon({
    name,
    size = 22,
}) {
    const paths = {
        messages: (
            <>
                <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.8-4.1A8.5 8.5 0 1 1 21 11.5Z" />
                <path d="M8 10h8M8 14h5" />
            </>
        ),

        faqs: (
            <>
                <circle cx="12" cy="12" r="9" />
                <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4" />
                <path d="M12 17h.01" />
            </>
        ),

        categories: (
            <>
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
            </>
        ),

        articles: (
            <>
                <path d="M4 19V5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2Z" />
                <path d="M4 17h15M8 7h7M8 11h5" />
            </>
        ),

        refresh: (
            <>
                <path d="M20 7v5h-5" />
                <path d="M4 17v-5h5" />
                <path d="M6 8a7 7 0 0 1 12-2l2 6" />
                <path d="M18 16a7 7 0 0 1-12 2l-2-6" />
            </>
        ),

        arrow: (
            <>
                <path d="M5 12h14" />
                <path d="m13 6 6 6-6 6" />
            </>
        ),

        eye: (
            <>
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
            </>
        ),

        alert: (
            <>
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v5M12 16h.01" />
            </>
        ),

        check: (
            <>
                <circle cx="12" cy="12" r="9" />
                <path d="m8 12 3 3 5-6" />
            </>
        ),
    }

    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {paths[name] ?? paths.alert}
        </svg>
    )
}

/* =========================================================
   STATISTICS HELPERS
========================================================= */

function percentage(value, total) {
    if (
        !Number.isFinite(value) ||
        !Number.isFinite(total) ||
        total <= 0
    ) {
        return 0
    }

    return Math.min(
        100,
        Math.max(0, (value / total) * 100),
    )
}

function percentageLabel(value, total) {
    if (!total) {
        return '-'
    }

    return `${Math.round(percentage(value, total))}%`
}

/* =========================================================
   OVERVIEW STAT CARD
========================================================= */

function OverviewStatCard({
    title,
    value,
    description,
    icon,
    tone = 'neutral',
    resource,
    onNavigate,
}) {
    return (
        <article
            className="support-overview-stat"
            data-tone={tone}
        >
            <div className="support-overview-stat__top">
                <span className="support-overview-stat__icon">
                    <OverviewIcon name={icon} />
                </span>

                {typeof onNavigate === 'function' && (
                    <button
                        type="button"
                        className="support-overview-icon-button"
                        aria-label={`Manage ${title.toLowerCase()}`}
                        onClick={() => onNavigate(resource)}
                    >
                        <OverviewIcon
                            name="arrow"
                            size={17}
                        />
                    </button>
                )}
            </div>

            <span className="support-overview-stat__label">
                {title}
            </span>

            <strong className="support-overview-stat__value">
                {formatSupportCount(value)}
            </strong>

            <span className="support-overview-stat__description">
                {description}
            </span>
        </article>
    )
}

/* =========================================================
   DISTRIBUTION PANEL
========================================================= */

function DistributionPanel({
    title,
    description,
    total,
    rows,
    resource,
    onNavigate,
}) {
    return (
        <article className="support-overview-panel">
            <header className="support-overview-panel__header">
                <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                </div>

                <strong className="support-overview-panel__total">
                    {formatSupportCount(total)}
                </strong>
            </header>

            <div className="support-overview-distribution">
                {rows.map((row) => (
                    <div
                        key={row.label}
                        className="support-overview-distribution__row"
                    >
                        <div className="support-overview-distribution__labels">
                            <span className="support-overview-distribution__name">
                                <span
                                    className="support-overview-dot"
                                    data-tone={row.tone}
                                    aria-hidden="true"
                                />

                                {row.label}
                            </span>

                            <span className="support-overview-distribution__numbers">
                                <strong>
                                    {formatSupportCount(row.value)}
                                </strong>

                                <span>
                                    {percentageLabel(row.value, total)}
                                </span>
                            </span>
                        </div>

                        <div
                            className="support-overview-progress"
                            role="progressbar"
                            aria-label={row.label}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.round(
                                percentage(row.value, total),
                            )}
                            aria-valuetext={
                                `${formatSupportCount(row.value)} of ${formatSupportCount(total)}`
                            }
                        >
                            <span
                                className="support-overview-progress__fill"
                                data-tone={row.tone}
                                style={{
                                    width: `${percentage(row.value, total)}%`,
                                }}
                            />
                        </div>
                    </div>
                ))}
            </div>

            {total === 0 && (
                <p className="support-overview-empty-note">
                    No records have been added yet.
                </p>
            )}

            {typeof onNavigate === 'function' && (
                <button
                    type="button"
                    className="support-overview-text-button"
                    onClick={() => onNavigate(resource)}
                >
                    Manage records

                    <OverviewIcon
                        name="arrow"
                        size={16}
                    />
                </button>
            )}
        </article>
    )
}

/* =========================================================
   ATTENTION ITEM
========================================================= */

function AttentionItem({
    title,
    description,
    count,
    tone,
    resource,
    onNavigate,
}) {
    const content = (
        <>
            <span
                className="support-overview-attention__icon"
                data-tone={tone}
            >
                <OverviewIcon
                    name={count > 0 ? 'alert' : 'check'}
                    size={19}
                />
            </span>

            <span className="support-overview-attention__content">
                <strong>{title}</strong>
                <span>{description}</span>
            </span>

            <strong className="support-overview-attention__count">
                {formatSupportCount(count)}
            </strong>

            {typeof onNavigate === 'function' && (
                <OverviewIcon
                    name="arrow"
                    size={16}
                />
            )}
        </>
    )

    if (typeof onNavigate === 'function') {
        return (
            <button
                type="button"
                className="support-overview-attention__item"
                onClick={() => onNavigate(resource)}
            >
                {content}
            </button>
        )
    }

    return (
        <div className="support-overview-attention__item">
            {content}
        </div>
    )
}

/* =========================================================
   LOADING STATE
========================================================= */

function OverviewLoading() {
    return (
        <div
            className="support-overview-loading"
            role="status"
            aria-label="Loading support statistics"
        >
            <span className="support-overview-sr-only">
                Loading support statistics.
            </span>

            <div className="support-overview-stat-grid">
                {Array.from({ length: 4 }, (_, index) => (
                    <div
                        key={index}
                        className="support-overview-skeleton"
                        aria-hidden="true"
                    >
                        <span />
                        <span />
                        <span />
                    </div>
                ))}
            </div>

            <div className="support-overview-panel-grid">
                {Array.from({ length: 4 }, (_, index) => (
                    <div
                        key={index}
                        className="support-overview-skeleton support-overview-skeleton--panel"
                        aria-hidden="true"
                    >
                        <span />
                        <span />
                        <span />
                        <span />
                    </div>
                ))}
            </div>
        </div>
    )
}

/* =========================================================
   ERROR STATE
========================================================= */

function OverviewError({
    message,
    onRetry,
}) {
    return (
        <div
            className="support-overview-feedback"
            role="alert"
        >
            <span className="support-overview-feedback__icon">
                <OverviewIcon
                    name="alert"
                    size={30}
                />
            </span>

            <h3>Unable to load support statistics</h3>

            <p>
                {message || 'Please try loading the overview again.'}
            </p>

            <button
                type="button"
                className="support-overview-button"
                onClick={onRetry}
            >
                <OverviewIcon
                    name="refresh"
                    size={16}
                />

                Try again
            </button>
        </div>
    )
}

/* =========================================================
   MAIN SUPPORT OVERVIEW
========================================================= */

export default function SupportOverview({
    enabled = true,
    onNavigate,
}) {
    const {
        overview,
        loading,
        error,
        errorMessage,
        reload,
    } = useSupportOverview(enabled)

    if (!enabled) {
        return null
    }

    const messages = overview?.messages
    const faqs = overview?.faqs
    const categories = overview?.categories
    const articles = overview?.articles

    const unresolved = messages
        ? messages.new + messages.read
        : 0

    const inactiveCategories = categories
        ? Math.max(0, categories.total - categories.active)
        : 0

    const publishedNotVisible = articles
        ? Math.max(
            0,
            articles.published - articles.publiclyVisible,
        )
        : 0

    return (
        <section
            className="support-overview"
            aria-label="Customer support overview"
            aria-busy={loading}
        >
            <header className="support-overview-header">
                <div>
                    <h2>Support overview</h2>

                    <p>
                        Monitor customer enquiries and manage
                        your website's help content.
                    </p>
                </div>

                <button
                    type="button"
                    className="support-overview-button"
                    disabled={loading}
                    onClick={reload}
                >
                    <span
                        className={
                            loading
                                ? 'support-overview-refreshing'
                                : undefined
                        }
                    >
                        <OverviewIcon
                            name="refresh"
                            size={17}
                        />
                    </span>

                    {loading ? 'Refreshing...' : 'Refresh'}
                </button>
            </header>

            {loading ? (
                <OverviewLoading />
            ) : error ? (
                <OverviewError
                    message={errorMessage}
                    onRetry={reload}
                />
            ) : !overview ? (
                <OverviewError
                    message="No overview data was returned."
                    onRetry={reload}
                />
            ) : (
                <>
                    {/* Primary resource statistics */}

                    <div className="support-overview-stat-grid">
                        <OverviewStatCard
                            title="Customer messages"
                            value={messages.total}
                            description={`${formatSupportCount(messages.new)} new enquiries`}
                            icon="messages"
                            tone="blue"
                            resource="messages"
                            onNavigate={onNavigate}
                        />

                        <OverviewStatCard
                            title="FAQs"
                            value={faqs.total}
                            description={`${formatSupportCount(faqs.published)} published FAQs`}
                            icon="faqs"
                            tone="green"
                            resource="faqs"
                            onNavigate={onNavigate}
                        />

                        <OverviewStatCard
                            title="Support categories"
                            value={categories.total}
                            description={`${formatSupportCount(categories.active)} active categories`}
                            icon="categories"
                            tone="amber"
                            resource="categories"
                            onNavigate={onNavigate}
                        />

                        <OverviewStatCard
                            title="Knowledge base"
                            value={articles.total}
                            description={`${formatSupportCount(articles.publiclyVisible)} publicly visible articles`}
                            icon="articles"
                            tone="purple"
                            resource="articles"
                            onNavigate={onNavigate}
                        />
                    </div>

                    {/* Operational summary */}

                    <div className="support-overview-summary">
                        <article className="support-overview-summary__item">
                            <span>Unresolved enquiries</span>

                            <strong>
                                {formatSupportCount(unresolved)}
                            </strong>

                            <small>
                                New and read customer messages
                            </small>
                        </article>

                        <article className="support-overview-summary__item">
                            <span>Resolution rate</span>

                            <strong>
                                {percentageLabel(
                                    messages.resolved,
                                    messages.total,
                                )}
                            </strong>

                            <small>
                                Resolved messages as a share of all messages
                            </small>
                        </article>

                        <article className="support-overview-summary__item">
                            <span>Publicly visible articles</span>

                            <strong>
                                {formatSupportCount(
                                    articles.publiclyVisible,
                                )}
                            </strong>

                            <small>
                                Available in active support categories
                            </small>
                        </article>

                        <article className="support-overview-summary__item">
                            <span>Total article views</span>

                            <strong>
                                {formatSupportCount(
                                    articles.totalViews,
                                )}
                            </strong>

                            <small>
                                Recorded views across knowledge base articles
                            </small>
                        </article>
                    </div>

                    {/* Resource breakdowns */}

                    <div className="support-overview-panel-grid">
                        <DistributionPanel
                            title="Customer messages"
                            description="Enquiry status breakdown"
                            total={messages.total}
                            resource="messages"
                            onNavigate={onNavigate}
                            rows={[
                                {
                                    label: 'New',
                                    value: messages.new,
                                    tone: 'blue',
                                },
                                {
                                    label: 'Read',
                                    value: messages.read,
                                    tone: 'amber',
                                },
                                {
                                    label: 'Resolved',
                                    value: messages.resolved,
                                    tone: 'green',
                                },
                            ]}
                        />

                        <DistributionPanel
                            title="FAQ publication"
                            description="Published and unpublished questions"
                            total={faqs.total}
                            resource="faqs"
                            onNavigate={onNavigate}
                            rows={[
                                {
                                    label: 'Published',
                                    value: faqs.published,
                                    tone: 'green',
                                },
                                {
                                    label: 'Unpublished',
                                    value: faqs.unpublished,
                                    tone: 'neutral',
                                },
                            ]}
                        />

                        <DistributionPanel
                            title="Support categories"
                            description="Category availability"
                            total={categories.total}
                            resource="categories"
                            onNavigate={onNavigate}
                            rows={[
                                {
                                    label: 'Active',
                                    value: categories.active,
                                    tone: 'green',
                                },
                                {
                                    label: 'Inactive',
                                    value: inactiveCategories,
                                    tone: 'neutral',
                                },
                                {
                                    label: 'Featured (subset of active)',
                                    value: categories.featured,
                                    tone: 'purple',
                                },
                            ]}
                        />

                        <DistributionPanel
                            title="Knowledge base articles"
                            description="Article publication lifecycle"
                            total={articles.total}
                            resource="articles"
                            onNavigate={onNavigate}
                            rows={[
                                {
                                    label: 'Drafts',
                                    value: articles.drafts,
                                    tone: 'amber',
                                },
                                {
                                    label: 'Published',
                                    value: articles.published,
                                    tone: 'green',
                                },
                                {
                                    label: 'Archived',
                                    value: articles.archived,
                                    tone: 'neutral',
                                },
                            ]}
                        />
                    </div>

                    {/* Operational attention */}

                    <article className="support-overview-panel">
                        <header className="support-overview-panel__header">
                            <div>
                                <h3>Attention and content review</h3>

                                <p>
                                    Review customer enquiries and
                                    support content availability.
                                </p>
                            </div>
                        </header>

                        <div className="support-overview-attention">
                            <AttentionItem
                                title="New customer enquiries"
                                description="Messages awaiting initial review."
                                count={messages.new}
                                tone={messages.new > 0 ? 'blue' : 'green'}
                                resource="messages"
                                onNavigate={onNavigate}
                            />

                            <AttentionItem
                                title="Read but unresolved"
                                description="Reviewed enquiries that remain open."
                                count={messages.read}
                                tone={messages.read > 0 ? 'amber' : 'green'}
                                resource="messages"
                                onNavigate={onNavigate}
                            />

                            <AttentionItem
                                title="Unpublished FAQs"
                                description="Questions not currently published."
                                count={faqs.unpublished}
                                tone="neutral"
                                resource="faqs"
                                onNavigate={onNavigate}
                            />

                            <AttentionItem
                                title="Draft articles"
                                description="Knowledge base content awaiting publication."
                                count={articles.drafts}
                                tone="neutral"
                                resource="articles"
                                onNavigate={onNavigate}
                            />

                            <AttentionItem
                                title="Published articles not publicly visible"
                                description="Published records that do not meet current public visibility conditions."
                                count={publishedNotVisible}
                                tone={publishedNotVisible > 0 ? 'amber' : 'green'}
                                resource="articles"
                                onNavigate={onNavigate}
                            />
                        </div>
                    </article>

                    {/* Public visibility information */}

                    <aside className="support-overview-notice">
                        <span className="support-overview-notice__icon">
                            <OverviewIcon name="eye" />
                        </span>

                        <div>
                            <strong>
                                Public knowledge base visibility
                            </strong>

                            <p>
                                Published articles are publicly visible
                                when their publication date has been
                                reached and their parent support category
                                is active. Published status alone does
                                not guarantee public visibility.
                            </p>
                        </div>
                    </aside>
                </>
            )}
        </section>
    )
}