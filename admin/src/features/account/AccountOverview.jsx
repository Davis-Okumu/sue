import {
    ACCOUNT_CAPABILITY_LABELS,
} from './account.constants.js'

import {
    formatAccountDate,
} from './account.validation.js'

import {
    AccountNotice,
} from './AccountShared.jsx'

import './AccountOverview.css'

export default function AccountOverview({
    overview,
    onNavigate,
}) {
    const profile = overview.profile
    const capabilities = overview.capabilities ?? {}

    const initials = (
        `${profile.firstName?.[0] ?? ''}${profile.lastName?.[0] ?? ''}`
    ).toUpperCase()

    return (
        <div className="account-overview">
            <section className="account-panel account-profile-summary">
                <div className="account-avatar" aria-hidden="true">
                    {initials || 'AD'}
                </div>

                <div>
                    <h2>
                        {profile.firstName} {profile.lastName}
                    </h2>

                    <p>{profile.email}</p>

                    <span className="account-status account-status--active">
                        {profile.status}
                    </span>
                </div>

                <button
                    type="button"
                    className="account-button account-button--secondary"
                    onClick={() => onNavigate('profile')}
                >
                    Edit profile
                </button>
            </section>

            <div className="account-overview-metrics">
                <section className="account-panel">
                    <span className="account-muted">
                        Active sessions
                    </span>

                    <strong>{overview.activeSessionCount}</strong>

                    <button
                        type="button"
                        className="account-button account-button--secondary"
                        onClick={() => onNavigate('sessions')}
                    >
                        Manage sessions
                    </button>
                </section>

                <section className="account-panel">
                    <span className="account-muted">
                        Session duration
                    </span>

                    <strong>
                        {overview.sessionDurationHours} hours
                    </strong>

                    <span className="account-muted">
                        Administrator authentication policy
                    </span>
                </section>

                <section className="account-panel">
                    <span className="account-muted">
                        Access level
                    </span>

                    <strong>Administrator</strong>

                    <span className="account-muted">
                        Full administrator access
                    </span>
                </section>
            </div>

            <section className="account-panel">
                <h2>Account information</h2>

                <dl className="account-information-grid">
                    <div>
                        <dt>Account ID</dt>
                        <dd>{profile.id}</dd>
                    </div>

                    <div>
                        <dt>Created</dt>
                        <dd>
                            {formatAccountDate(profile.createdAt)}
                        </dd>
                    </div>

                    <div>
                        <dt>Last login</dt>
                        <dd>
                            {formatAccountDate(profile.lastLoginAt)}
                        </dd>
                    </div>

                    <div>
                        <dt>Password last changed</dt>
                        <dd>
                            {formatAccountDate(profile.passwordChangedAt)}
                        </dd>
                    </div>
                </dl>
            </section>

            <section className="account-panel">
                <h2>Security capabilities</h2>

                <div className="account-capability-grid">
                    {Object.entries(ACCOUNT_CAPABILITY_LABELS)
                        .map(([key, label]) => (
                            <div key={key}>
                                <span>{label}</span>

                                <span className={
                                    capabilities[key] === true
                                        ? 'account-status account-status--active'
                                        : 'account-status'
                                }>
                                    {capabilities[key] === true
                                        ? 'Supported'
                                        : 'Unavailable'}
                                </span>
                            </div>
                        ))}
                </div>

                <AccountNotice>
                    All administrator accounts currently have
                    full access. MFA and granular permissions
                    are not enforced by the current system.
                </AccountNotice>
            </section>
        </div>
    )
}
