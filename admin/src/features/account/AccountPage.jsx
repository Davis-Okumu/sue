import { useState } from 'react'

import {
    useAdminAuth,
} from '../auth/useAdminAuth.js'

import {
    ACCOUNT_TABS,
} from './account.constants.js'

import {
    useAccountOverview,
} from './useAccount.js'

import {
    AccountRequestState,
} from './AccountShared.jsx'

import AccountOverview from './AccountOverview.jsx'
import AccountProfile from './AccountProfile.jsx'
import AccountSecurity from './AccountSecurity.jsx'
import AccountSessions from './AccountSessions.jsx'
import AdministratorsDirectory from './AdministratorsDirectory.jsx'
import AccountActivity from './AccountActivity.jsx'

import './AccountPage.css'

export default function AccountPage() {
    const [tab, setTab] = useState('overview')

    const {
        isAuthenticated,
        refreshProfile,
    } = useAdminAuth()

    const overview = useAccountOverview(
        isAuthenticated === true,
    )

    async function refreshAccount() {
        overview.reload()
    }

    async function profileSaved() {
        overview.reload()

        if (typeof refreshProfile === 'function') {
            await refreshProfile()
        }
    }

    if (!isAuthenticated) {
        return null
    }

    return (
        <main className="account-page">
            <header className="account-page-header">
                <div>
                    <span className="account-page-eyebrow">
                        Administration
                    </span>

                    <h1>Account & security</h1>

                    <p>
                        Manage your administrator profile,
                        sessions and account security.
                    </p>
                </div>

                <button
                    type="button"
                    className="account-button account-button--secondary"
                    disabled={overview.loading}
                    onClick={overview.reload}
                >
                    Refresh account
                </button>
            </header>

            <nav
                className="account-navigation"
                aria-label="Account sections"
            >
                {ACCOUNT_TABS.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        aria-current={
                            tab === item.id
                                ? 'page'
                                : undefined
                        }
                        className={
                            tab === item.id
                                ? 'account-tab account-tab--active'
                                : 'account-tab'
                        }
                        onClick={() => setTab(item.id)}
                    >
                        {item.label}
                    </button>
                ))}
            </nav>

            {tab === 'security' ? (
                <AccountSecurity />
            ) : tab === 'activity' ? (
                <AccountActivity />
            ) : (
                <AccountRequestState request={overview}>
                    {(data) => {
                        switch (tab) {
                            case 'profile':
                                return (
                                    <AccountProfile
                                        key={`${data.profile.id}:${data.profile.updatedAt}`}
                                        profile={data.profile}
                                        onSaved={profileSaved}
                                    />
                                )

                            case 'sessions':
                                return (
                                    <AccountSessions
                                        currentSessionId={data.currentSessionId}
                                        onChanged={refreshAccount}
                                    />
                                )

                            case 'administrators':
                                return (
                                    <AdministratorsDirectory
                                        currentAdminId={data.profile.id}
                                    />
                                )

                            default:
                                return (
                                    <AccountOverview
                                        overview={data}
                                        onNavigate={setTab}
                                    />
                                )
                        }
                    }}
                </AccountRequestState>
            )}
        </main>
    )
}
