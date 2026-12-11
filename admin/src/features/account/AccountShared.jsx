import {
    useState,
} from 'react'

import './AccountShared.css'

export function AccountNotice({
    children,
    type = 'info',
}) {
    if (!children) {
        return null
    }

    return (
        <div
            className={`account-notice account-notice--${type}`}
            role={type === 'error' ? 'alert' : 'status'}
        >
            {children}
        </div>
    )
}

export function AccountRequestState({
    request,
    children,
}) {
    if (request.loading) {
        return (
            <div className="account-state" role="status">
                Loading account information...
            </div>
        )
    }

    if (request.error) {
        return (
            <div className="account-state">
                <AccountNotice type="error">
                    {request.error}
                </AccountNotice>

                <button
                    type="button"
                    className="account-button"
                    onClick={request.reload}
                >
                    Try again
                </button>
            </div>
        )
    }

    if (!request.data) {
        return (
            <AccountNotice>
                Account information is unavailable.
            </AccountNotice>
        )
    }

    return children(request.data)
}

export function AccountField({
    label,
    children,
}) {
    return (
        <label className="account-field">
            <span>{label}</span>
            {children}
        </label>
    )
}

export function AccountPagination({
    pagination,
    onPageChange,
}) {
    if (!pagination) {
        return null
    }

    return (
        <div className="account-pagination">
            <span>
                {pagination.total} records
            </span>

            <div className="account-actions">
                <button
                    type="button"
                    className="account-button account-button--secondary"
                    disabled={!pagination.hasPrevious}
                    onClick={() => onPageChange(
                        pagination.page - 1,
                    )}
                >
                    Previous
                </button>

                <span>
                    Page {pagination.page} of{' '}
                    {Math.max(1, pagination.totalPages)}
                </span>

                <button
                    type="button"
                    className="account-button account-button--secondary"
                    disabled={!pagination.hasNext}
                    onClick={() => onPageChange(
                        pagination.page + 1,
                    )}
                >
                    Next
                </button>
            </div>
        </div>
    )
}

export function PasswordConfirmation({
    title,
    description,
    actionLabel = 'Confirm',
    danger = false,
    busy,
    error,
    onConfirm,
    onCancel,
}) {
    const [password, setPassword] = useState('')

    async function submit(event) {
        event.preventDefault()

        if (busy || !password) {
            return
        }

        const value = password

        setPassword('')

        await onConfirm(value)
    }

    return (
        <section
            className="account-confirmation"
            aria-label={title}
        >
            <h3>{title}</h3>
            <p>{description}</p>

            <form onSubmit={submit}>
                <AccountField label="Your current password">
                    <input
                        type="password"
                        autoComplete="current-password"
                        value={password}
                        required
                        disabled={busy}
                        onChange={(event) => setPassword(
                            event.target.value,
                        )}
                    />
                </AccountField>

                <AccountNotice type="error">
                    {error}
                </AccountNotice>

                <div className="account-actions">
                    <button
                        type="button"
                        className="account-button account-button--secondary"
                        disabled={busy}
                        onClick={onCancel}
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        disabled={busy || !password}
                        className={
                            danger
                                ? 'account-button account-button--danger'
                                : 'account-button'
                        }
                    >
                        {busy ? 'Processing...' : actionLabel}
                    </button>
                </div>
            </form>
        </section>
    )
}
