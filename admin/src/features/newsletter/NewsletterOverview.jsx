import {
    useNewsletterOverview,
} from './useNewsletter.js'

import {
    getNewsletterOverviewMetrics,
    formatNewsletterCount,
    formatNewsletterPercentage,
    getNewsletterStatusLabel,
} from './newsletter.utils.js'

import './NewsletterOverview.css'

/* =========================================================
   SUE ADMIN - NEWSLETTER OVERVIEW
========================================================= */

const METRIC_CARDS = Object.freeze([
    {
        key: 'total',
        label: 'Total subscribers',
        description: 'All recorded newsletter subscriptions',
        icon: 'users',
        tone: 'neutral',
    },
    {
        key: 'subscribed',
        label: 'Confirmed subscribers',
        description: 'Currently subscribed records',
        icon: 'check',
        tone: 'success',
    },
    {
        key: 'pending',
        label: 'Pending confirmations',
        description: 'Awaiting subscription confirmation',
        icon: 'clock',
        tone: 'warning',
    },
    {
        key: 'unsubscribed',
        label: 'Unsubscribed',
        description: 'No longer subscribed to the newsletter',
        icon: 'minus',
        tone: 'neutral',
    },
    {
        key: 'eligibleSubscribers',
        label: 'Marketing eligible',
        description: 'Eligible according to backend consent rules',
        icon: 'mail',
        tone: 'success',
    },
    {
        key: 'expiredConfirmations',
        label: 'Expired confirmations',
        description: 'Pending records with expired confirmation',
        icon: 'alert',
        tone: 'warning',
    },
])

const STATUS_DISTRIBUTION = Object.freeze([
    {
        status: 'subscribed',
        count: 'subscribed',
        ratio: 'subscribedRate',
        tone: 'success',
    },
    {
        status: 'pending',
        count: 'pending',
        ratio: 'pendingRate',
        tone: 'warning',
    },
    {
        status: 'unsubscribed',
        count: 'unsubscribed',
        ratio: 'unsubscribedShare',
        tone: 'neutral',
    },
])

/* =========================================================
   1. ICONS
========================================================= */

function OverviewIcon({
    name,
    size = 20,
}) {
    let content

    switch (name) {
        case 'users':
            content = (
                <>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                </>
            )
            break

        case 'check':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        case 'clock':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                </>
            )
            break

        case 'minus':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8 12h8" />
                </>
            )
            break

        case 'mail':
            content = (
                <>
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                </>
            )
            break

        case 'alert':
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v6M12 16h.01" />
                </>
            )
            break

        case 'refresh':
            content = (
                <>
                    <path d="M20 7v5h-5M4 17v-5h5" />
                    <path d="M6 8a7 7 0 0 1 12-2l2 6M4 12l2 6a7 7 0 0 0 12-2" />
                </>
            )
            break

        case 'download':
            content = (
                <>
                    <path d="M12 3v12m-5-5 5 5 5-5" />
                    <path d="M4 16v4h16v-4" />
                </>
            )
            break

        case 'arrow':
            content = (
                <>
                    <path d="M4 12h15m-6-6 6 6-6 6" />
                </>
            )
            break

        case 'shield':
            content = (
                <>
                    <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z" />
                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        default:
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 11v5M12 8h.01" />
                </>
            )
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
            focusable="false"
        >
            {content}
        </svg>
    )
}

/* =========================================================
   2. METRIC CARDS
========================================================= */

function MetricCard({
    definition,
    value,
}) {
    return (
        <article className="newsletter-overview__metric">
            <div className="newsletter-overview__metric-top">
                <span
                    className={
                        `newsletter-overview__icon ` +
                        `newsletter-overview__icon--${definition.tone}`
                    }
                >
                    <OverviewIcon name={definition.icon} />
                </span>

                <span className="newsletter-overview__metric-label">
                    {definition.label}
                </span>
            </div>

            <strong className="newsletter-overview__metric-value">
                {formatNewsletterCount(value)}
            </strong>

            <p className="newsletter-overview__metric-description">
                {definition.description}
            </p>
        </article>
    )
}

/* =========================================================
   3. DISTRIBUTION BARS
========================================================= */

function DistributionBar({
    label,
    count,
    ratio,
    tone = 'neutral',
}) {
    const available =
        typeof ratio === 'number' &&
        Number.isFinite(ratio) &&
        ratio >= 0 &&
        ratio <= 1

    const percentage = available
        ? ratio * 100
        : 0

    return (
        <div className="newsletter-overview__distribution-item">
            <div className="newsletter-overview__distribution-heading">
                <span>{label}</span>

                <div className="newsletter-overview__distribution-values">
                    <strong>
                        {formatNewsletterCount(count)}
                    </strong>

                    <span>
                        {formatNewsletterPercentage(ratio)}
                    </span>
                </div>
            </div>

            <div
                className="newsletter-overview__track"
                role="img"
                aria-label={
                    `${label}: ` +
                    formatNewsletterPercentage(ratio)
                }
            >
                {available && (
                    <div
                        className={
                            `newsletter-overview__fill ` +
                            `newsletter-overview__fill--${tone}`
                        }
                        style={{
                            width: `${percentage}%`,
                        }}
                    />
                )}
            </div>
        </div>
    )
}

function SubscriptionDistribution({
    metrics,
}) {
    return (
        <section className="newsletter-overview__panel">
            <div className="newsletter-overview__panel-heading">
                <div>
                    <h3>Subscription distribution</h3>

                    <p>
                        Current subscription status breakdown.
                    </p>
                </div>

                <span className="newsletter-overview__panel-icon">
                    <OverviewIcon name="users" />
                </span>
            </div>

            <div className="newsletter-overview__distribution">
                {STATUS_DISTRIBUTION.map((definition) => (
                    <DistributionBar
                        key={definition.status}
                        label={
                            getNewsletterStatusLabel(
                                definition.status,
                            )
                        }
                        count={metrics[definition.count]}
                        ratio={metrics[definition.ratio]}
                        tone={definition.tone}
                    />
                ))}
            </div>

            {metrics.total === 0 && (
                <p className="newsletter-overview__muted-note">
                    Percentage calculations will become available
                    when subscriptions have been recorded.
                </p>
            )}

            <div className="newsletter-overview__panel-footer">
                <span>Total subscription records</span>

                <strong>
                    {formatNewsletterCount(metrics.total)}
                </strong>
            </div>
        </section>
    )
}

/* =========================================================
   4. MARKETING ELIGIBILITY
========================================================= */

function MarketingEligibility({
    metrics,
}) {
    const eligible = metrics.eligibleSubscribers

    const notEligible =
        Number.isSafeInteger(metrics.total) &&
        Number.isSafeInteger(eligible) &&
        eligible <= metrics.total
            ? metrics.total - eligible
            : null

    const notEligibleShare =
        typeof metrics.eligibleShare === 'number'
            ? 1 - metrics.eligibleShare
            : null

    return (
        <section className="newsletter-overview__panel">
            <div className="newsletter-overview__panel-heading">
                <div>
                    <h3>Marketing eligibility</h3>

                    <p>
                        Subscriber eligibility under current backend rules.
                    </p>
                </div>

                <span className="newsletter-overview__panel-icon">
                    <OverviewIcon name="shield" />
                </span>
            </div>

            <div className="newsletter-overview__highlight">
                <span>Eligible share of all records</span>

                <strong>
                    {formatNewsletterPercentage(
                        metrics.eligibleShare,
                    )}
                </strong>
            </div>

            <div className="newsletter-overview__distribution">
                <DistributionBar
                    label="Eligible for marketing"
                    count={eligible}
                    ratio={metrics.eligibleShare}
                    tone="success"
                />

                <DistributionBar
                    label="Not currently eligible"
                    count={notEligible}
                    ratio={notEligibleShare}
                    tone="neutral"
                />
            </div>

            <div className="newsletter-overview__notice">
                <OverviewIcon
                    name="shield"
                    size={18}
                />

                <p>
                    Subscription status alone does not establish
                    marketing eligibility. The backend remains
                    authoritative for consent and export eligibility.
                </p>
            </div>
        </section>
    )
}

/* =========================================================
   5. ATTENTION REQUIRED
========================================================= */

function AttentionItem({
    icon,
    title,
    description,
    value,
}) {
    const requiresAttention =
        Number.isSafeInteger(value) &&
        value > 0

    return (
        <div className="newsletter-overview__attention-item">
            <span
                className={
                    'newsletter-overview__icon ' +
                    (
                        requiresAttention
                            ? 'newsletter-overview__icon--warning'
                            : 'newsletter-overview__icon--neutral'
                    )
                }
            >
                <OverviewIcon name={icon} />
            </span>

            <div className="newsletter-overview__attention-content">
                <h4>{title}</h4>
                <p>{description}</p>
            </div>

            <strong className="newsletter-overview__attention-value">
                {formatNewsletterCount(value)}
            </strong>
        </div>
    )
}

function AttentionPanel({
    metrics,
}) {
    return (
        <section className="newsletter-overview__panel">
            <div className="newsletter-overview__panel-heading">
                <div>
                    <h3>Attention required</h3>

                    <p>
                        Subscription records that may require review.
                    </p>
                </div>

                <span className="newsletter-overview__panel-icon">
                    <OverviewIcon name="alert" />
                </span>
            </div>

            <div className="newsletter-overview__attention-list">
                <AttentionItem
                    icon="clock"
                    title="Pending confirmations"
                    description="Subscriptions awaiting confirmation."
                    value={metrics.pending}
                />

                <AttentionItem
                    icon="alert"
                    title="Expired confirmations"
                    description="Pending subscriptions with expired confirmation."
                    value={metrics.expiredConfirmations}
                />
            </div>

            <div className="newsletter-overview__panel-footer">
                <span>
                    Expired share of pending records
                </span>

                <strong>
                    {formatNewsletterPercentage(
                        metrics.expiredConfirmationShare,
                    )}
                </strong>
            </div>

            <p className="newsletter-overview__muted-note">
                Expired confirmations are included in pending
                records and are not an additional subscription status.
            </p>
        </section>
    )
}

/* =========================================================
   6. QUICK NAVIGATION
========================================================= */

function QuickAction({
    icon,
    title,
    description,
    onClick,
}) {
    return (
        <button
            type="button"
            className="newsletter-overview__quick-action"
            onClick={onClick}
        >
            <span className="newsletter-overview__icon newsletter-overview__icon--success">
                <OverviewIcon name={icon} />
            </span>

            <span className="newsletter-overview__quick-content">
                <strong>{title}</strong>
                <span>{description}</span>
            </span>

            <span className="newsletter-overview__quick-arrow">
                <OverviewIcon
                    name="arrow"
                    size={17}
                />
            </span>
        </button>
    )
}

function QuickActions({
    onNavigate,
    canExport,
}) {
    if (typeof onNavigate !== 'function') {
        return null
    }

    return (
        <section className="newsletter-overview__panel">
            <div className="newsletter-overview__panel-heading">
                <div>
                    <h3>Quick actions</h3>

                    <p>
                        Open newsletter administration tools.
                    </p>
                </div>
            </div>

            <div className="newsletter-overview__quick-list">
                <QuickAction
                    icon="users"
                    title="Manage subscribers"
                    description="Search and review subscription records."
                    onClick={() => onNavigate('subscribers')}
                />

                {canExport && (
                    <QuickAction
                        icon="download"
                        title="Export subscribers"
                        description="Generate a CSV of eligible subscribers."
                        onClick={() => onNavigate('export')}
                    />
                )}
            </div>
        </section>
    )
}

/* =========================================================
   7. LOADING, ERROR AND EMPTY STATES
========================================================= */

function OverviewLoading() {
    return (
        <div
            className="newsletter-overview__loading"
            role="status"
        >
            <span className="newsletter-overview__sr-only">
                Loading newsletter statistics.
            </span>

            <div
                className="newsletter-overview__metrics"
                aria-hidden="true"
            >
                {METRIC_CARDS.map((definition) => (
                    <div
                        key={definition.key}
                        className="newsletter-overview__metric newsletter-overview__skeleton-card"
                    >
                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--icon" />

                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--label" />

                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--value" />

                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--description" />
                    </div>
                ))}
            </div>

            <div
                className="newsletter-overview__panels"
                aria-hidden="true"
            >
                {[0, 1].map((index) => (
                    <div
                        key={index}
                        className="newsletter-overview__panel newsletter-overview__skeleton-panel"
                    >
                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--label" />

                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--description" />

                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--description" />

                        <span className="newsletter-overview__skeleton newsletter-overview__skeleton--description" />
                    </div>
                ))}
            </div>
        </div>
    )
}

function OverviewError({
    message,
    onRetry,
}) {
    return (
        <div
            className="newsletter-overview__feedback"
            role="alert"
        >
            <span className="newsletter-overview__icon newsletter-overview__icon--danger">
                <OverviewIcon
                    name="alert"
                    size={24}
                />
            </span>

            <h3>Unable to load newsletter statistics</h3>

            <p>
                {message ||
                    'Newsletter statistics are currently unavailable.'}
            </p>

            <button
                type="button"
                className="newsletter-overview__button newsletter-overview__button--primary"
                onClick={onRetry}
            >
                <OverviewIcon
                    name="refresh"
                    size={17}
                />

                Try again
            </button>
        </div>
    )
}

function OverviewEmpty() {
    return (
        <div
            className="newsletter-overview__empty"
            role="status"
        >
            <span className="newsletter-overview__icon newsletter-overview__icon--neutral">
                <OverviewIcon name="mail" />
            </span>

            <div>
                <h3>No newsletter subscribers yet</h3>

                <p>
                    Subscription statistics will appear as
                    newsletter records are created.
                </p>
            </div>
        </div>
    )
}

/* =========================================================
   8. MAIN OVERVIEW COMPONENT
========================================================= */

export default function NewsletterOverview({
    enabled = true,
    canExport = false,
    onNavigate,
}) {
    const {
        overview,
        loading,
        ready,
        error,
        errorMessage,
        reload,
    } = useNewsletterOverview(enabled)

    if (!enabled) {
        return null
    }

    const metrics = getNewsletterOverviewMetrics(
        overview,
    )

    const unavailable =
        !loading &&
        (
            Boolean(error) ||
            !ready ||
            !overview
        )

    return (
        <section
            className="newsletter-overview"
            aria-label="Newsletter overview"
            aria-busy={loading}
        >
            <header className="newsletter-overview__header">
                <div>
                    <span className="newsletter-overview__eyebrow">
                        Newsletter analytics
                    </span>

                    <h2>Subscription overview</h2>

                    <p>
                        Monitor newsletter subscriptions,
                        confirmations and marketing eligibility.
                    </p>
                </div>

                <button
                    type="button"
                    className="newsletter-overview__button"
                    onClick={reload}
                    disabled={loading}
                >
                    <span
                        className={
                            loading
                                ? 'newsletter-overview__refreshing'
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
            ) : unavailable ? (
                <OverviewError
                    message={errorMessage}
                    onRetry={reload}
                />
            ) : (
                <>
                    {metrics.total === 0 && (
                        <OverviewEmpty />
                    )}

                    <div className="newsletter-overview__metrics">
                        {METRIC_CARDS.map((definition) => (
                            <MetricCard
                                key={definition.key}
                                definition={definition}
                                value={metrics[definition.key]}
                            />
                        ))}
                    </div>

                    <div className="newsletter-overview__panels">
                        <SubscriptionDistribution
                            metrics={metrics}
                        />

                        <MarketingEligibility
                            metrics={metrics}
                        />

                        <AttentionPanel
                            metrics={metrics}
                        />

                        <QuickActions
                            onNavigate={onNavigate}
                            canExport={canExport === true}
                        />
                    </div>

                    <footer className="newsletter-overview__footer">
                        <OverviewIcon
                            name="info"
                            size={16}
                        />

                        <p>
                            Statistics reflect the latest successful
                            overview request. Percentages represent
                            current record distributions, not historical
                            conversion or churn rates.
                        </p>
                    </footer>
                </>
            )}
        </section>
    )
}
