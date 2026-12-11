import {
    useCallback,
    useState,
} from 'react'

import { accountApi } from './account.api.js'

import {
    useAdministrators,
    useAccountRequest,
    useAccountMutation,
} from './useAccount.js'

import {
    formatAccountDate,
} from './account.validation.js'

import {
    AccountField,
    AccountNotice,
    AccountRequestState,
    AccountPagination,
    PasswordConfirmation,
} from './AccountShared.jsx'

import AdministratorForm from './AdministratorForm.jsx'

import './AdministratorsDirectory.css'

function AdministratorDetails({
    id,
    onClose,
}) {
    const loader = useCallback(
        (signal) => accountApi.administrator(id, signal),
        [id],
    )

    const request = useAccountRequest(
        loader,
        `administrator:${id}`,
    )

    return (
        <section className="account-panel administrator-details">
            <div className="account-section-header">
                <h2>Administrator details</h2>

                <button
                    type="button"
                    className="account-button account-button--secondary"
                    onClick={onClose}
                >
                    Close
                </button>
            </div>

            <AccountRequestState request={request}>
                {(admin) => (
                    <dl className="account-information-grid">
                        <div>
                            <dt>Name</dt>
                            <dd>
                                {admin.firstName} {admin.lastName}
                            </dd>
                        </div>

                        <div>
                            <dt>Email</dt>
                            <dd>{admin.email}</dd>
                        </div>

                        <div>
                            <dt>Status</dt>
                            <dd>{admin.status}</dd>
                        </div>

                        <div>
                            <dt>Last login</dt>
                            <dd>
                                {formatAccountDate(admin.lastLoginAt)}
                            </dd>
                        </div>

                        <div>
                            <dt>Created</dt>
                            <dd>
                                {formatAccountDate(admin.createdAt)}
                            </dd>
                        </div>

                        <div>
                            <dt>Password changed</dt>
                            <dd>
                                {formatAccountDate(
                                    admin.passwordChangedAt,
                                )}
                            </dd>
                        </div>
                    </dl>
                )}
            </AccountRequestState>
        </section>
    )
}

export default function AdministratorsDirectory({
    currentAdminId,
}) {
    const [filters, setFilters] = useState({
        page: 1,
        limit: 25,
        search: '',
        status: '',
    })

    const [search, setSearch] = useState('')
    const [creating, setCreating] = useState(false)
    const [selectedId, setSelectedId] = useState(null)
    const [action, setAction] = useState(null)
    const [success, setSuccess] = useState(null)

    const request = useAdministrators(filters)
    const mutation = useAccountMutation()

    function selectStatus(administrator) {
        mutation.clearError()
        setSuccess(null)

        setAction({
            administrator,
            status: administrator.status === 'active'
                ? 'inactive'
                : 'active',
        })
    }

    async function confirm(password) {
        const result = await mutation.execute(
            () => accountApi.changeAdministratorStatus(
                action.administrator,
                action.status,
                password,
            ),
        )

        if (result.ok) {
            setSuccess('Administrator status updated.')
            setAction(null)
            setSelectedId(null)
            request.reload()
        }
    }

    if (creating) {
        return (
            <AdministratorForm
                onCancel={() => setCreating(false)}
                onCreated={() => {
                    setCreating(false)
                    setSuccess('Administrator created.')
                    setFilters((previous) => ({
                        ...previous,
                        page: 1,
                    }))
                    request.reload()
                }}
            />
        )
    }

    return (
        <div className="administrators-directory">
            <section className="account-panel">
                <div className="account-section-header">
                    <div>
                        <h2>Administrators</h2>

                        <p className="account-muted">
                            Manage authorized administrator
                            accounts.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="account-button"
                        disabled={mutation.busy}
                        onClick={() => {
                            setAction(null)
                            setSelectedId(null)
                            setCreating(true)
                        }}
                    >
                        Create administrator
                    </button>
                </div>

                <AccountNotice>
                    Every active administrator has full
                    access. Account deactivation revokes
                    existing sessions. Permanent deletion
                    is not supported.
                </AccountNotice>

                <AccountNotice type="success">
                    {success}
                </AccountNotice>

                {action && (
                    <PasswordConfirmation
                        key={action.administrator.id}
                        title={
                            action.status === 'inactive'
                                ? 'Deactivate administrator'
                                : 'Activate administrator'
                        }
                        description={
                            action.status === 'inactive'
                                ? `Deactivate ${action.administrator.email} and revoke their sessions?`
                                : `Restore full administrator access for ${action.administrator.email}?`
                        }
                        actionLabel={
                            action.status === 'inactive'
                                ? 'Deactivate'
                                : 'Activate'
                        }
                        danger={action.status === 'inactive'}
                        busy={mutation.busy}
                        error={mutation.error}
                        onConfirm={confirm}
                        onCancel={() => setAction(null)}
                    />
                )}

                <form
                    className="administrator-filters"
                    onSubmit={(event) => {
                        event.preventDefault()

                        setFilters((previous) => ({
                            ...previous,
                            search: search.trim(),
                            page: 1,
                        }))
                    }}
                >
                    <AccountField label="Search">
                        <input
                            type="search"
                            value={search}
                            maxLength={100}
                            placeholder="Name or email"
                            onChange={(event) => setSearch(
                                event.target.value,
                            )}
                        />
                    </AccountField>

                    <AccountField label="Status">
                        <select
                            value={filters.status}
                            onChange={(event) => setFilters(
                                (previous) => ({
                                    ...previous,
                                    status: event.target.value,
                                    page: 1,
                                }),
                            )}
                        >
                            <option value="">All statuses</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    </AccountField>

                    <button
                        type="submit"
                        className="account-button"
                    >
                        Search
                    </button>
                </form>

                <AccountRequestState request={request}>
                    {(data) => (
                        <>
                            <div className="account-table-scroll">
                                <table className="account-table">
                                    <thead>
                                        <tr>
                                            <th>Administrator</th>
                                            <th>Status</th>
                                            <th>Last login</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {data.items.map((admin) => {
                                            const self =
                                                String(admin.id) ===
                                                String(currentAdminId)

                                            return (
                                                <tr key={admin.id}>
                                                    <td>
                                                        <strong>
                                                            {admin.firstName}{' '}
                                                            {admin.lastName}
                                                        </strong>

                                                        <div className="account-muted">
                                                            {admin.email}
                                                        </div>

                                                        {self && (
                                                            <span className="account-status">
                                                                Your account
                                                            </span>
                                                        )}
                                                    </td>

                                                    <td>
                                                        <span className={
                                                            admin.status === 'active'
                                                                ? 'account-status account-status--active'
                                                                : 'account-status'
                                                        }>
                                                            {admin.status}
                                                        </span>
                                                    </td>

                                                    <td>
                                                        {formatAccountDate(
                                                            admin.lastLoginAt,
                                                        )}
                                                    </td>

                                                    <td>
                                                        <div className="account-actions">
                                                            <button
                                                                type="button"
                                                                className="account-button account-button--secondary"
                                                                onClick={() => setSelectedId(
                                                                    admin.id,
                                                                )}
                                                            >
                                                                View
                                                            </button>

                                                            {!self && (
                                                                <button
                                                                    type="button"
                                                                    className={
                                                                        admin.status === 'active'
                                                                            ? 'account-button account-button--danger'
                                                                            : 'account-button'
                                                                    }
                                                                    disabled={mutation.busy}
                                                                    onClick={() => selectStatus(admin)}
                                                                >
                                                                    {admin.status === 'active'
                                                                        ? 'Deactivate'
                                                                        : 'Activate'}
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}

                                        {!data.items.length && (
                                            <tr>
                                                <td colSpan={4}>
                                                    No administrators found.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            <AccountPagination
                                pagination={data.pagination}
                                onPageChange={(page) => setFilters(
                                    (previous) => ({
                                        ...previous,
                                        page,
                                    }),
                                )}
                            />
                        </>
                    )}
                </AccountRequestState>
            </section>

            {selectedId && (
                <AdministratorDetails
                    key={selectedId}
                    id={selectedId}
                    onClose={() => setSelectedId(null)}
                />
            )}
        </div>
    )
}
