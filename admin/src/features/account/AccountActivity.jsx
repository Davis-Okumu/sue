import { useState } from 'react'

import {
    ACCOUNT_EVENT_LABELS,
} from './account.constants.js'

import {
    formatAccountDate,
} from './account.validation.js'

import {
    useAccountActivity,
} from './useAccount.js'

import {
    AccountNotice,
    AccountRequestState,
    AccountPagination,
} from './AccountShared.jsx'

import './AccountActivity.css'

function ActivityDetails({ value }) {
    let details = value

    if (typeof details === 'string') {
        try {
            details = JSON.parse(details)
        } catch {
            return <span>Details unavailable</span>
        }
    }

    if (!details || typeof details !== 'object') {
        return <span>-</span>
    }

    return (
        <div className="account-activity-details">
            {Number.isFinite(Number(details.revokedCount)) &&
                details.revokedCount !== undefined && (
                    <span>
                        Sessions revoked: {Number(details.revokedCount)}
                    </span>
                )}

            {['active', 'inactive'].includes(details.previousStatus) &&
                ['active', 'inactive'].includes(details.status) && (
                    <span>
                        {details.previousStatus} to {details.status}
                    </span>
                )}
        </div>
    )
}

export default function AccountActivity() {
    const [page, setPage] = useState(1)

    const request = useAccountActivity(page, 25)

    return (
        <section className="account-panel account-activity">
            <div className="account-section-header">
                <div>
                    <h2>Account activity</h2>

                    <p className="account-muted">
                        Recorded account and administrator
                        management events.
                    </p>
                </div>

                <button
                    type="button"
                    className="account-button account-button--secondary"
                    onClick={request.reload}
                    disabled={request.loading}
                >
                    Refresh
                </button>
            </div>

            <AccountNotice>
                This history includes supported account
                management events. It is not a complete
                login, logout or password-change audit log.
            </AccountNotice>

            <AccountRequestState request={request}>
                {(data) => (
                    <>
                        <div className="account-table-scroll">
                            <table className="account-table">
                                <thead>
                                    <tr>
                                        <th>Event</th>
                                        <th>Actor</th>
                                        <th>Target</th>
                                        <th>Details</th>
                                        <th>Date</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {data.items.map((event) => (
                                        <tr key={event.id}>
                                            <td>
                                                {ACCOUNT_EVENT_LABELS[
                                                    event.eventType
                                                ] ?? 'Account event'}
                                            </td>

                                            <td>
                                                #{event.actorAdminId}
                                            </td>

                                            <td>
                                                {event.targetAdminId
                                                    ? `#${event.targetAdminId}`
                                                    : '-'}
                                            </td>

                                            <td>
                                                <ActivityDetails
                                                    value={event.eventDetails}
                                                />
                                            </td>

                                            <td>
                                                {formatAccountDate(
                                                    event.createdAt,
                                                )}
                                            </td>
                                        </tr>
                                    ))}

                                    {!data.items.length && (
                                        <tr>
                                            <td colSpan={5}>
                                                No account activity recorded.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <AccountPagination
                            pagination={data.pagination}
                            onPageChange={setPage}
                        />
                    </>
                )}
            </AccountRequestState>
        </section>
    )
}
