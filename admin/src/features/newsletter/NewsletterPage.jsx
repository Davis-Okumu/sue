import {
    useCallback,
    useId,
    useRef,
    useState,
} from 'react'

import {
    useAdminAuth,
} from '../auth/useAdminAuth.js'

import PageHeader from '../../components/common/PageHeader.jsx'

import NewsletterOverview from './NewsletterOverview.jsx'
import NewsletterSubscribers from './NewsletterSubscribers.jsx'
import NewsletterSubscriberDetails from './NewsletterSubscriberDetails.jsx'
import NewsletterDeliveryStatus from './NewsletterDeliveryStatus.jsx'
import NewsletterExport from './NewsletterExport.jsx'

import {
    MARKETING_TABS,
} from './marketing/marketing.constants.js'

import MarketingCampaignWorkspace from './marketing/MarketingCampaignWorkspace.jsx'
import MarketingAnalytics from './marketing/MarketingAnalytics.jsx'
import MarketingAutomations from './marketing/MarketingAutomations.jsx'
import MarketingOperations from './marketing/MarketingOperations.jsx'
import TemplatesPage from './templates/TemplatesPage.jsx'
import AudiencesPage from './audiences/AudiencesPage.jsx'

import {
    assertNewsletterId,
} from './newsletter.api.js'

import {
    useNewsletterOverview,
} from './useNewsletter.js'

import './NewsletterPage.css'

/* =========================================================
   SUE ADMIN - MAIN NEWSLETTER PAGE
========================================================= */

const TAB_DESCRIPTIONS = Object.freeze({
    overview: 'Subscription analytics and eligibility',
    subscribers: 'Subscriber records and consent',
    campaigns: 'Create and manage newsletter campaigns',
    templates: 'Reusable newsletter designs and versions',
    audiences: 'Subscriber segments and eligibility',
    analytics: 'Recorded campaign performance',
    automations: 'Future marketing workflows',
    export: 'Authorized marketing CSV exports',
    operations: 'System restrictions and readiness',
})

/* =========================================================
   1. ICONS
========================================================= */

function NewsletterPageIcon({
    name,
    size = 21,
}) {
    let content

    switch (name) {
        case 'overview':
            content = (
                <>
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                </>
            )
            break

        case 'subscribers':
            content = (
                <>
                    <circle cx="9" cy="7" r="3" />
                    <path d="M3 21v-3a6 6 0 0 1 12 0v3" />
                    <path d="M16 4a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 4v3" />
                </>
            )
            break

        case 'export':
            content = (
                <>
                    <path d="M12 3v12m-5-5 5 5 5-5" />
                    <path d="M4 16v5h16v-5" />
                </>
            )
            break

        case 'campaigns':
            content = (
                <>
                    <path d="M3 11v3l14 5V6L3 11Z" />
                    <path d="M17 10h3v5h-3M6 15l2 6h3l-2-5" />
                </>
            )
            break

        case 'templates':
            content = (
                <>
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <path d="M3 9h18M10 9v12" />
                </>
            )
            break

        case 'audiences':
            content = (
                <>
                    <circle cx="8" cy="7" r="3" />
                    <circle cx="17" cy="9" r="2" />
                    <path d="M2 21v-3a6 6 0 0 1 12 0v3M16 14a5 5 0 0 1 6 5v2" />
                </>
            )
            break

        case 'analytics':
            content = (
                <>
                    <path d="M3 3v18h18M8 17v-5M13 17V7M18 17V4" />
                </>
            )
            break

        case 'automations':
            content = (
                <>
                    <rect x="9" y="2" width="6" height="6" rx="1" />
                    <rect x="2" y="16" width="6" height="6" rx="1" />
                    <rect x="16" y="16" width="6" height="6" rx="1" />
                    <path d="M12 8v4M5 16v-4h14v4" />
                </>
            )
            break

        case 'operations':
            content = (
                <>
                    <rect x="3" y="3" width="18" height="7" rx="2" />
                    <rect x="3" y="14" width="18" height="7" rx="2" />
                    <path d="M7 6.5h.01M7 17.5h.01M11 6.5h6M11 17.5h6" />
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

        case 'shield':
            content = (
                <>
                    <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z" />
                    <path d="m8 12 3 3 5-6" />
                </>
            )
            break

        case 'lock':
            content = (
                <>
                    <rect x="5" y="10" width="14" height="11" rx="2" />
                    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </>
            )
            break

        case 'close':
            content = (
                <path d="m6 6 12 12M18 6 6 18" />
            )
            break

        case 'details':
            content = (
                <>
                    <circle cx="12" cy="7" r="4" />
                    <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
                </>
            )
            break

        default:
            content = (
                <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v6M12 16h.01" />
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
   2. ACCESS STATES
========================================================= */

function NewsletterAccessState({
    mode,
}) {
    const states = {
        loading: {
            title: 'Checking administrator access',
            description: 'Please wait while your session is verified.',
        },
        unavailable: {
            title: 'Administrator access unavailable',
            description: 'Your session could not be verified. Try again after connectivity is restored.',
        },
        denied: {
            title: 'Administrator access required',
            description: 'Sign in with an authorized administrator account to access newsletter management.',
        },
    }

    const state = states[mode] ?? states.denied

    return (
        <section
            className="newsletter-page__access"
            role={mode === 'loading' ? 'status' : 'alert'}
        >
            <span className="newsletter-page__access-icon">
                {mode === 'loading' ? (
                    <span
                        className="newsletter-page__spinner"
                        aria-hidden="true"
                    />
                ) : (
                    <NewsletterPageIcon
                        name="lock"
                        size={28}
                    />
                )}
            </span>

            <h2>{state.title}</h2>
            <p>{state.description}</p>
        </section>
    )
}

/* =========================================================
   3. WORKSPACE INFORMATION
========================================================= */

function NewsletterWorkspaceNotice({
    canManage,
    canExport,
}) {
    return (
        <aside className="newsletter-page__notice">
            <span className="newsletter-page__notice-icon">
                <NewsletterPageIcon
                    name="shield"
                    size={23}
                />
            </span>

            <div className="newsletter-page__notice-content">
                <h3>Consent-aware newsletter management</h3>

                <p>
                    Review subscription records, monitor welcome
                    email delivery and manage marketing eligibility
                    using the existing server-side newsletter rules.
                </p>

                <div className="newsletter-page__access-labels">
                    <span className="newsletter-page__access-label">
                        {canManage
                            ? 'Subscriber management enabled'
                            : 'Subscriber records are read-only'}
                    </span>

                    <span className="newsletter-page__access-label">
                        {canExport
                            ? 'CSV export enabled'
                            : 'CSV export unavailable'}
                    </span>
                </div>
            </div>
        </aside>
    )
}

/* =========================================================
   4. ACCESSIBLE TAB NAVIGATION
========================================================= */

function NewsletterNavigation({
    activeTab,
    tabs,
    baseId,
    onNavigate,
}) {
    const tabRefs = useRef({})

    function handleKeyDown(event, index) {
        let nextIndex = index

        switch (event.key) {
            case 'ArrowRight':
                nextIndex = (index + 1) % tabs.length
                break

            case 'ArrowLeft':
                nextIndex =
                    (index - 1 + tabs.length) % tabs.length
                break

            case 'Home':
                nextIndex = 0
                break

            case 'End':
                nextIndex = tabs.length - 1
                break

            default:
                return
        }

        event.preventDefault()

        const nextTab = tabs[nextIndex]

        onNavigate(nextTab.id)
        tabRefs.current[nextTab.id]?.focus()
    }

    return (
        <nav
            className="newsletter-page__navigation"
            aria-label="Newsletter sections"
        >
            <div
                className="newsletter-page__tabs"
                role="tablist"
                aria-label="Newsletter management"
            >
                {tabs.map((tab, index) => {
                    const selected = activeTab === tab.id

                    return (
                        <button
                            key={tab.id}
                            ref={(element) => {
                                tabRefs.current[tab.id] = element
                            }}
                            type="button"
                            role="tab"
                            id={`${baseId}-tab-${tab.id}`}
                            aria-selected={selected}
                            aria-controls={`${baseId}-panel-${tab.id}`}
                            tabIndex={selected ? 0 : -1}
                            className={
                                selected
                                    ? 'newsletter-page__tab newsletter-page__tab--active'
                                    : 'newsletter-page__tab'
                            }
                            onClick={() => onNavigate(tab.id)}
                            onKeyDown={(event) => {
                                handleKeyDown(event, index)
                            }}
                        >
                            <span className="newsletter-page__tab-icon">
                                <NewsletterPageIcon name={tab.id} />
                            </span>

                            <span className="newsletter-page__tab-text">
                                <strong>{tab.label}</strong>

                                <small>
                                    {TAB_DESCRIPTIONS[tab.id]}
                                </small>
                            </span>
                        </button>
                    )
                })}
            </div>
        </nav>
    )
}

/* =========================================================
   5. CURRENT CONSENT VERSION
========================================================= */

function NewsletterConsentVersion({
    overview,
    loading,
    error,
    onRetry,
}) {
    const version =
        typeof overview?.consentVersion === 'string' &&
        overview.consentVersion.trim()
            ? overview.consentVersion
            : null

    return (
        <div className="newsletter-page__consent">
            <div className="newsletter-page__consent-text">
                <span className="newsletter-page__consent-label">
                    Current newsletter consent version
                </span>

                <strong>
                    {loading
                        ? 'Loading...'
                        : version ?? 'Unavailable'}
                </strong>

                {!loading && !version && (
                    <p>
                        Version comparison is unavailable.
                        Server-side marketing eligibility remains
                        authoritative.
                    </p>
                )}
            </div>

            {error && (
                <button
                    type="button"
                    className="newsletter-page__button"
                    onClick={onRetry}
                >
                    Retry
                </button>
            )}
        </div>
    )
}

/* =========================================================
   6. SELECTED SUBSCRIBER WORKSPACE
========================================================= */

function NewsletterSelectedSubscriber({
    subscriberId,
    revision,
    onOpenDetails,
    onClear,
}) {
    if (!subscriberId) {
        return null
    }

    return (
        <section
            className="newsletter-page__selected"
            aria-label="Selected subscriber monitoring"
        >
            <header className="newsletter-page__selected-header">
                <div className="newsletter-page__selected-heading">
                    <span className="newsletter-page__selected-icon">
                        <NewsletterPageIcon name="mail" />
                    </span>

                    <div>
                        <h3>Selected subscriber</h3>

                        <p>
                            Subscriber reference: {subscriberId}
                        </p>
                    </div>
                </div>

                <div className="newsletter-page__actions">
                    <button
                        type="button"
                        className="newsletter-page__button"
                        onClick={onOpenDetails}
                    >
                        <NewsletterPageIcon
                            name="details"
                            size={17}
                        />

                        View details
                    </button>

                    <button
                        type="button"
                        className="newsletter-page__button"
                        onClick={onClear}
                    >
                        <NewsletterPageIcon
                            name="close"
                            size={17}
                        />

                        Clear selection
                    </button>
                </div>
            </header>

            <NewsletterDeliveryStatus
                key={`${subscriberId}-${revision}`}
                subscriberId={subscriberId}
                enabled
            />
        </section>
    )
}

/* =========================================================
   7. MAIN AUTHENTICATED WORKSPACE
========================================================= */

function NewsletterWorkspace({
    canManage,
    canExport,
}) {
    const baseId = useId()

    const [activeTab, setActiveTab] = useState('overview')
    const [subscriberId, setSubscriberId] = useState(null)
    const [detailsOpen, setDetailsOpen] = useState(false)

    const [overviewRevision, setOverviewRevision] =
        useState(0)

    const [subscriberRevision, setSubscriberRevision] =
        useState(0)

    const [deliveryRevision, setDeliveryRevision] =
        useState(0)

    const [selectionError, setSelectionError] =
        useState('')

    const panelRefs = useRef({})

    const {
        overview,
        loading: consentLoading,
        error: consentError,
        reload: reloadConsent,
    } = useNewsletterOverview(activeTab === 'subscribers')

    const currentConsentVersion =
        typeof overview?.consentVersion === 'string' &&
        overview.consentVersion.trim()
            ? overview.consentVersion
            : null

    const tabs = MARKETING_TABS.filter(
        (tab) => tab.id !== 'export' || canExport,
    )

    const visibleTab = tabs.some(
        (tab) => tab.id === activeTab,
    )
        ? activeTab
        : 'overview'

    const navigate = useCallback((nextTab) => {
        const exists = MARKETING_TABS.some(
            (tab) => tab.id === nextTab,
        )

        if (!exists) {
            return
        }

        if (nextTab === 'export' && !canExport) {
            return
        }

        setDetailsOpen(false)
        setActiveTab(nextTab)
        setSelectionError('')
    }, [canExport])

    function navigateFromOverview(nextTab) {
        navigate(nextTab)

        requestAnimationFrame(() => {
            panelRefs.current[nextTab]?.focus()
        })
    }

    function viewSubscriber(id) {
        try {
            const normalizedId = assertNewsletterId(id)

            setSelectionError('')
            setSubscriberId(normalizedId)
            setDetailsOpen(true)
        } catch {
            setSelectionError(
                'The selected subscriber reference is invalid.',
            )
        }
    }

    function clearSubscriber() {
        setDetailsOpen(false)
        setSubscriberId(null)
        setSelectionError('')
    }

    function handleListChanged() {
        setOverviewRevision((value) => value + 1)
        setDeliveryRevision((value) => value + 1)
        reloadConsent()
    }

    function handleDetailsChanged() {
        setOverviewRevision((value) => value + 1)
        setSubscriberRevision((value) => value + 1)
        setDeliveryRevision((value) => value + 1)
        reloadConsent()
    }

    return (
        <div className="newsletter-page__workspace">
            <NewsletterWorkspaceNotice
                canManage={canManage}
                canExport={canExport}
            />

            <NewsletterNavigation
                activeTab={visibleTab}
                tabs={tabs}
                baseId={baseId}
                onNavigate={navigate}
            />

            {tabs.map((tab) => {
                const active = visibleTab === tab.id

                return (
                    <section
                        key={tab.id}
                        ref={(element) => {
                            panelRefs.current[tab.id] = element
                        }}
                        id={`${baseId}-panel-${tab.id}`}
                        role="tabpanel"
                        aria-labelledby={`${baseId}-tab-${tab.id}`}
                        tabIndex={0}
                        hidden={!active}
                        className="newsletter-page__panel"
                    >
                        {active && tab.id === 'overview' && (
                            <NewsletterOverview
                                key={overviewRevision}
                                enabled
                                canExport={canExport}
                                onNavigate={navigateFromOverview}
                            />
                        )}

                        {active && tab.id === 'subscribers' && (
                            <div className="newsletter-page__subscriber-workspace">
                                <NewsletterConsentVersion
                                    overview={overview}
                                    loading={consentLoading}
                                    error={consentError}
                                    onRetry={reloadConsent}
                                />

                                {selectionError && (
                                    <div
                                        className="newsletter-page__error"
                                        role="alert"
                                    >
                                        {selectionError}
                                    </div>
                                )}

                                <NewsletterSubscribers
                                    key={subscriberRevision}
                                    enabled
                                    canManage={canManage}
                                    currentConsentVersion={
                                        currentConsentVersion
                                    }
                                    onViewSubscriber={viewSubscriber}
                                    onChanged={handleListChanged}
                                />

                                <NewsletterSelectedSubscriber
                                    subscriberId={subscriberId}
                                    revision={deliveryRevision}
                                    onOpenDetails={() => {
                                        setDetailsOpen(true)
                                    }}
                                    onClear={clearSubscriber}
                                />

                                {detailsOpen && subscriberId && (
                                    <NewsletterSubscriberDetails
                                        key={subscriberId}
                                        subscriberId={subscriberId}
                                        enabled
                                        canManage={canManage}
                                        currentConsentVersion={
                                            currentConsentVersion
                                        }
                                        onClose={() => {
                                            setDetailsOpen(false)
                                        }}
                                        onChanged={handleDetailsChanged}
                                    />
                                )}
                            </div>
                        )}

                        {active && tab.id === 'campaigns' && (
                            <MarketingCampaignWorkspace
                                enabled
                                canManage={canManage}
                            />
                        )}

                        {active && tab.id === 'templates' && (
                            <TemplatesPage
                                enabled
                                canManage={canManage}
                            />
                        )}

                        {active && tab.id === 'audiences' && (
                            <AudiencesPage
                                enabled
                                canManage={canManage}
                            />
                        )}

                        {active && tab.id === 'analytics' && (
                            <MarketingAnalytics enabled />
                        )}

                        {active && tab.id === 'automations' && (
                            <MarketingAutomations enabled />
                        )}

                        {active && tab.id === 'operations' && (
                            <MarketingOperations enabled />
                        )}

                        {active &&
                            tab.id === 'export' &&
                            canExport && (
                                <NewsletterExport
                                    enabled
                                    canExport={canExport}
                                />
                            )}
                    </section>
                )
            })}
        </div>
    )
}

/* =========================================================
   8. PUBLIC NEWSLETTER PAGE
========================================================= */

export default function NewsletterPage({
    canManage: managementAccess = true,
    canExport: exportAccess = true,
}) {
    const {
        isAuthenticated,
        isInitializing,
        isUnavailable,
    } = useAdminAuth()

    const authenticated =
        isAuthenticated === true &&
        !isInitializing &&
        !isUnavailable

    const canManage =
        authenticated &&
        managementAccess === true

    const canExport =
        authenticated &&
        exportAccess === true

    let accessMode = null

    if (isInitializing) {
        accessMode = 'loading'
    } else if (isUnavailable) {
        accessMode = 'unavailable'
    } else if (!authenticated) {
        accessMode = 'denied'
    }

    return (
        <main className="newsletter-page">
            <PageHeader
                eyebrow="Communication"
                title="Newsletter marketing"
                description="Manage subscribers, campaigns, reusable templates, audience segments, analytics and marketing operations."
            />

            {accessMode ? (
                <NewsletterAccessState mode={accessMode} />
            ) : (
                <NewsletterWorkspace
                    canManage={canManage}
                    canExport={canExport}
                />
            )}
        </main>
    )
}