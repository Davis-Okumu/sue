import {
    useEffect,
    useState,
} from 'react'

import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'

import {
    SETTINGS_NAVIGATION,
    EDITABLE_SECTIONS,
} from './settings.constants.js'

import { useSettingsConfiguration } from './useSettings.js'

import SettingsOverview from './SettingsOverview.jsx'
import SettingsEditor from './SettingsEditor.jsx'
import SettingsDirectory from './SettingsDirectory.jsx'
import SettingsHistory from './SettingsHistory.jsx'

import './SettingsPage.css'

export default function SettingsPage() {
    const request = useSettingsConfiguration()

    const [tab, setTab] = useState('overview')
    const [dirty, setDirty] = useState(false)
    const [busy, setBusy] = useState(false)
    const [pendingAction, setPendingAction] = useState(null)
    const [updatedRecords, setUpdatedRecords] = useState({})

    useEffect(() => {
        document.title = 'Website settings | SUE Administration'
    }, [])

    useEffect(() => {
        if (!dirty && !busy) return undefined

        function beforeUnload(event) {
            event.preventDefault()
            event.returnValue = ''
        }

        window.addEventListener('beforeunload', beforeUnload)

        return () => {
            window.removeEventListener(
                'beforeunload',
                beforeUnload,
            )
        }
    }, [dirty, busy])

    function applyAction(action) {
        setDirty(false)

        if (action.type === 'reload') {
            setUpdatedRecords({})
            request.reload()
        } else {
            setTab(action.tab)
        }
    }

    function navigate(next) {
        if (
            busy ||
            next === tab ||
            !SETTINGS_NAVIGATION.some(
                (item) => item.key === next,
            )
        ) {
            return
        }

        const action = { type: 'navigate', tab: next }

        if (dirty) {
            setPendingAction(action)
        } else {
            applyAction(action)
        }
    }

    function reload() {
        if (busy) return

        const action = { type: 'reload' }

        if (dirty) {
            setPendingAction(action)
        } else {
            applyAction(action)
        }
    }

    function handleSaved(record) {
        setUpdatedRecords((current) => ({
            ...current,
            [record.section]: record,
        }))

        setDirty(false)
    }

    const configuration = request.data
        ? {
            ...request.data,
            sections: request.data.sections.map(
                (record) =>
                    updatedRecords[record.section] ?? record,
            ),
        }
        : null

    const selected = configuration?.sections.find(
        (record) => record.section === tab,
    )

    return (
        <div className="website-settings-page">
            <PageHeader
                eyebrow="Administration"
                title="Website settings"
                description={
                    'Manage website identity, business configuration ' +
                    'and administrator change history.'
                }
                actions={
                    <Button
                        variant="outline"
                        onClick={reload}
                        disabled={request.loading || busy}
                    >
                        Refresh configuration
                    </Button>
                }
            />

            {request.loading ? (
                <section className="settings-panel">
                    <FeedbackState type="loading" />
                </section>
            ) : request.error ? (
                <section className="settings-panel">
                    <FeedbackState
                        type="error"
                        title="Configuration unavailable"
                        description={request.error.message}
                        onRetry={reload}
                    />

                    <p className="settings-muted">
                        Verify database migration and API availability.
                        Configuration cannot be edited until the server
                        returns a valid response.
                    </p>
                </section>
            ) : configuration && (
                <>
                    {configuration.capabilities
                        .publicConfigurationIntegrated !== true && (
                        <div className="settings-notice">
                            <strong>
                                Storefront integration pending
                            </strong>

                            <p>
                                Configuration changes are stored in the
                                backend. Public website application
                                requires the storefront integration stage.
                            </p>
                        </div>
                    )}

                    <div className="settings-layout">
                        <nav
                            className="settings-navigation"
                            aria-label="Website settings sections"
                        >
                            {SETTINGS_NAVIGATION.map((item) => (
                                <button
                                    key={item.key}
                                    type="button"
                                    disabled={busy}
                                    aria-current={
                                        tab === item.key
                                            ? 'page'
                                            : undefined
                                    }
                                    className={
                                        tab === item.key
                                            ? 'settings-nav-active'
                                            : ''
                                    }
                                    onClick={() => navigate(item.key)}
                                >
                                    {item.label}

                                    {tab === item.key && dirty && (
                                        <small>Unsaved</small>
                                    )}
                                </button>
                            ))}
                        </nav>

                        <main className="settings-content">
                            {tab === 'overview' && (
                                <SettingsOverview
                                    configuration={configuration}
                                    onNavigate={navigate}
                                />
                            )}

                            {EDITABLE_SECTIONS.includes(tab) &&
                                selected && (
                                    <SettingsEditor
                                        key={selected.section}
                                        record={selected}
                                        capabilities={
                                            configuration.capabilities
                                        }
                                        onSaved={handleSaved}
                                        onReload={reload}
                                        onDirtyChange={setDirty}
                                        onBusyChange={setBusy}
                                    />
                                )}

                            {tab === 'directory' && (
                                <SettingsDirectory
                                    configuration={configuration}
                                    onNavigate={navigate}
                                />
                            )}

                            {tab === 'history' && (
                                configuration.capabilities
                                    .configurationHistory === true
                                    ? <SettingsHistory />
                                    : (
                                        <FeedbackState
                                            type="empty"
                                            title="History unavailable"
                                            description={
                                                'The server has not enabled ' +
                                                'configuration history.'
                                            }
                                        />
                                    )
                            )}
                        </main>
                    </div>
                </>
            )}

            <ConfirmDialog
                open={Boolean(pendingAction)}
                title="Discard unsaved configuration?"
                description={
                    'Unsaved field values and change reasons will be lost.'
                }
                confirmLabel="Discard changes"
                danger
                onClose={() => setPendingAction(null)}
                onConfirm={async () => {
                    if (pendingAction) {
                        applyAction(pendingAction)
                    }
                }}
            />
        </div>
    )
}
