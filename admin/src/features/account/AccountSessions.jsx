import { useState } from 'react'

import { accountApi } from './account.api.js'

import {
    useAccountSessions,
    useAccountMutation,
} from './useAccount.js'

import {
    formatAccountDate,
} from './account.validation.js'

import {
    AccountNotice,
    AccountRequestState,
    AccountPagination,
    PasswordConfirmation,
} from './AccountShared.jsx'

import './AccountSessions.css'

export default function AccountSessions({
    currentSessionId,
    onChanged,
}) {
    const [page, setPage] = useState(1)
    const [action, setAction] = useState(null)
    const [success, setSuccess] = useState(null)

    const request = useAccountSessions(page, 25)
    const mutation = useAccountMutation()

    function selectAction(value) {
        mutation.clearError()
        setSuccess(null)
        setAction(value)
    }

    async function confirm(password) {
        const result = await mutation.execute(() => {
            if (action.type === 'others') {
                return accountApi.revokeOtherSessions(
                    password,
                )
            }

            return accountApi.revokeSession(
                action.id,
                password,
            )
        })

        if (result.ok) {
            setSuccess(
                action.type === 'others'
                    ? `${result.data.revokedCount} other sessions revoked.`
                    : 'Session revoked.',
            )

            setAction(null)
            setPage(1)
            request.reload()
            await onChanged?.()
        }
    }

    return (
        <section className="account-panel account-sessions">
            <div className="account-section-header">
                <div>
                    <h2>Active sessions</h2>

                    <p className="account-muted">
                        Review and revoke administrator
                        sessions associated with your account.
                    </p>
                </div>

                <button
                    type="button"
                    className="account-button account-button--danger"
                    disabled={
                        mutation.busy ||
                        request.loading ||
                        !request.data ||
                        Number(request.data.pagination?.total) <= 1
                    }
                    onClick={() => selectAction({
                        type: 'others',
                    })}
                >
                    Revoke other sessions
                </button>
            </div>

            <AccountNotice>
                Device names, IP addresses and browser
                details are not recorded by this session
                system.
            </AccountNotice>

            <AccountNotice type="success">
                {success}
            </AccountNotice>

            {action && (
                <PasswordConfirmation
                    key={action.id ?? 'others'}
                    title="Confirm session revocation"
                    description={
                        action.type === 'others'
                            ? 'Other sessions will be signed out. Your current session will be preserved.'
                            : 'The selected session will no longer have access.'
                    }
                    actionLabel="Revoke session"
                    danger
                    busy={mutation.busy}
                    error={mutation.error}
                    onConfirm={confirm}
                    onCancel={() => setAction(null)}
                />
            )}

            <AccountRequestState request={request}>
                {(data) => (
                    <>
                        <div className="account-table-scroll">
                            <table className="account-table">
                                <thead>
                                    <tr>
                                        <th>Session</th>
                                        <th>Created</th>
                                        <th>Expires</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {data.items.map((session) => {
                                        const current =
                                            session.isCurrent === true ||
                                            String(session.id) ===
                                                String(currentSessionId)

                                        return (
                                            <tr key={session.id}>
                                                <td>
                                                    #{session.id}

                                                    {current && (
                                                        <span className="account-status account-status--active">
                                                            Current session
                                                        </span>
                                                    )}
                                                </td>

                                                <td>
                                                    {formatAccountDate(
                                                        session.createdAt,
                                                    )}
                                                </td>

                                                <td>
                                                    {formatAccountDate(
                                                        session.expiresAt,
                                                    )}
                                                </td>

                                                <td>
                                                    {current ? (
                                                        <span className="account-muted">
                                                            Use logout
                                                        </span>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="account-button account-button--secondary"
                                                            disabled={mutation.busy}
                                                            onClick={() => selectAction({
                                                                type: 'single',
                                                                id: session.id,
                                                            })}
                                                        >
                                                            Revoke
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        )
                                    })}

                                    {!data.items.length && (
                                        <tr>
                                            <td colSpan={4}>
                                                No active sessions found.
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
