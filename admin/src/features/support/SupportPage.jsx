import {
    useCallback,
    useId,
    useRef,
    useState,
} from 'react'

import { useAdminAuth } from '../auth/useAdminAuth.js'

import PageHeader from '../../components/common/PageHeader.jsx'

import SupportOverview from './SupportOverview.jsx'
import SupportMessages from './SupportMessages.jsx'
import SupportFaqs from './SupportFaqs.jsx'
import SupportCategories from './SupportCategories.jsx'
import SupportArticles from './SupportArticles.jsx'

import { SUPPORT_TABS } from './support.utils.js'

import './SupportPage.css'

/* =========================================================
   SECTION CONFIGURATION
========================================================= */

const SECTION_COMPONENTS = Object.freeze({
    overview: SupportOverview,
    messages: SupportMessages,
    faqs: SupportFaqs,
    categories: SupportCategories,
    articles: SupportArticles,
})

const SECTION_DESCRIPTIONS = Object.freeze({
    overview:
        'Monitor customer support activity and content availability.',

    messages:
        'Review customer enquiries and manage their resolution status.',

    faqs:
        'Maintain frequently asked questions and published answers.',

    categories:
        'Organize the customer support knowledge base.',

    articles:
        'Create and maintain customer-facing knowledge base articles.',
})

const TAB_IDS = SUPPORT_TABS.map((tab) => tab.id)

/* =========================================================
   SECTION ICONS
========================================================= */

function SupportTabIcon({ name }) {
    const paths = {
        overview: (
            <>
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
            </>
        ),

        messages: (
            <>
                <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.8-4.2A8.5 8.5 0 1 1 21 11.5Z" />
                <path d="M8 10h9M8 14h6" />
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
                <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10H3Z" />
                <path d="M3 11h18" />
            </>
        ),

        articles: (
            <>
                <path d="M12 7c-3-3-6-3-9-2v14c3-1 6-1 9 2 3-3 6-3 9-2V5c-3-1-6-1-9 2Z" />
                <path d="M12 7v14" />
            </>
        ),
    }

    return (
        <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            {paths[name] ?? paths.overview}
        </svg>
    )
}

/* =========================================================
   ACCESSIBLE SECTION NAVIGATION
========================================================= */

function SupportNavigation({
    activeTab,
    onNavigate,
    instanceId,
}) {
    const tabRefs = useRef({})

    function handleKeyDown(event, tabId) {
        const index = TAB_IDS.indexOf(tabId)

        if (index < 0) return

        let nextIndex

        switch (event.key) {
            case 'ArrowRight':
                nextIndex = (index + 1) % TAB_IDS.length
                break

            case 'ArrowLeft':
                nextIndex =
                    (index - 1 + TAB_IDS.length) %
                    TAB_IDS.length
                break

            case 'Home':
                nextIndex = 0
                break

            case 'End':
                nextIndex = TAB_IDS.length - 1
                break

            default:
                return
        }

        event.preventDefault()

        const nextTab = TAB_IDS[nextIndex]

        onNavigate(nextTab)

        tabRefs.current[nextTab]?.focus()
    }

    return (
        <div className="support-page-navigation">
            <div
                className="support-page-tabs"
                role="tablist"
                aria-label="Support management sections"
                aria-orientation="horizontal"
            >
                {SUPPORT_TABS.map((tab) => {
                    const selected = activeTab === tab.id

                    return (
                        <button
                            key={tab.id}
                            ref={(element) => {
                                tabRefs.current[tab.id] = element
                            }}
                            id={`${instanceId}-tab-${tab.id}`}
                            type="button"
                            role="tab"
                            className="support-page-tab"
                            aria-selected={selected}
                            aria-controls={
                                `${instanceId}-panel-${tab.id}`
                            }
                            tabIndex={selected ? 0 : -1}
                            onClick={() => onNavigate(tab.id)}
                            onKeyDown={(event) =>
                                handleKeyDown(event, tab.id)
                            }
                        >
                            <SupportTabIcon name={tab.id} />

                            <span>{tab.label}</span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

/* =========================================================
   ACCESS AND AUTHENTICATION STATES
========================================================= */

function SupportAccessState({ mode }) {
    const states = {
        loading: {
            title: 'Checking administrator access',
            description:
                'Please wait while your administrative session is verified.',
        },

        unavailable: {
            title: 'Administrative session unavailable',
            description:
                'Your session could not be verified. Try reloading the page.',
        },

        denied: {
            title: 'Administrator access required',
            description:
                'An authenticated administrative session is required to access Support management.',
        },
    }

    const state = states[mode] ?? states.denied

    return (
        <section
            className="support-page-access"
            role={mode === 'loading' ? 'status' : 'alert'}
            aria-busy={mode === 'loading'}
        >
            <div
                className="support-page-access-icon"
                aria-hidden="true"
            >
                <SupportTabIcon name="faqs" />
            </div>

            <h2>{state.title}</h2>

            <p>{state.description}</p>
        </section>
    )
}

/* =========================================================
   ACTIVE SUPPORT WORKSPACE
========================================================= */

function SupportWorkspace({ canManage }) {
    const instanceId = useId()

    const [activeTab, setActiveTab] =
        useState('overview')

    const [revision, setRevision] =
        useState(0)

    const panelRefs = useRef({})

    const navigate = useCallback((tabId) => {
        if (!TAB_IDS.includes(tabId)) return

        setActiveTab(tabId)
    }, [])

    const navigateFromOverview = useCallback((tabId) => {
        if (!TAB_IDS.includes(tabId)) return

        setActiveTab(tabId)

        // The tab panel remains mounted even when inactive.
        // Focus is transferred after React commits the update.
        requestAnimationFrame(() => {
            panelRefs.current[tabId]?.focus()
        })
    }, [])

    const handleChanged = useCallback(() => {
        setRevision((previous) => previous + 1)
    }, [])

    return (
        <>
            {!canManage && (
                <div
                    className="support-page-readonly"
                    role="status"
                >
                    <SupportTabIcon name="faqs" />

                    <div>
                        <strong>Read-only access</strong>

                        <p>
                            You can review support records.
                            Management actions are unavailable.
                        </p>
                    </div>
                </div>
            )}

            <SupportNavigation
                activeTab={activeTab}
                onNavigate={navigate}
                instanceId={instanceId}
            />

            <div className="support-page-workspace">
                {SUPPORT_TABS.map((tab) => {
                    const selected = activeTab === tab.id

                    const Component =
                        SECTION_COMPONENTS[tab.id]

                    return (
                        <section
                            key={tab.id}
                            ref={(element) => {
                                panelRefs.current[tab.id] = element
                            }}
                            id={`${instanceId}-panel-${tab.id}`}
                            role="tabpanel"
                            aria-labelledby={
                                `${instanceId}-tab-${tab.id}`
                            }
                            className="support-page-panel"
                            tabIndex={0}
                            hidden={!selected}
                        >
                            {selected && Component && (
                                <>
                                    <span className="support-page-sr-only">
                                        {SECTION_DESCRIPTIONS[tab.id]}
                                    </span>

                                    {tab.id === 'overview' ? (
                                        <Component
                                            key={`overview-${revision}`}
                                            enabled={true}
                                            onNavigate={
                                                navigateFromOverview
                                            }
                                        />
                                    ) : (
                                        <Component
                                            enabled={true}
                                            canManage={canManage}
                                            onChanged={handleChanged}
                                        />
                                    )}
                                </>
                            )}
                        </section>
                    )
                })}
            </div>
        </>
    )
}

/* =========================================================
   MAIN SUPPORT PAGE
========================================================= */

export default function SupportPage({
    canManage: managementAccess = true,
}) {
    const {
        isAuthenticated,
        isInitializing,
        isUnavailable,
    } = useAdminAuth()

    const canManage =
        isAuthenticated === true &&
        managementAccess === true

    let accessMode = null

    if (isInitializing) {
        accessMode = 'loading'
    } else if (isUnavailable) {
        accessMode = 'unavailable'
    } else if (isAuthenticated !== true) {
        accessMode = 'denied'
    }

    return (
        <div className="support-page">
            <PageHeader
                eyebrow="Customer experience"
                title="Support"
                description="Manage customer enquiries, frequently asked questions and knowledge base content."
            />

            {accessMode ? (
                <SupportAccessState mode={accessMode} />
            ) : (
                <SupportWorkspace
                    canManage={canManage}
                />
            )}
        </div>
    )
}