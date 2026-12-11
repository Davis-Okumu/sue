import {
    useRef,
    useState,
} from 'react'

import Button from '../../components/common/Button.jsx'

import {
    CUSTOMER_STATUSES,
} from './customers.validation.js'

import {
    customerError,
    formatStatus,
} from './customers.utils.js'

import customersApi from './customers.api.js'

import './CustomerStatusForm.css'

const descriptions = {
    active: 'Allow the customer to access their account, subject to normal authentication and security checks.',
    suspended: 'Suspend customer account access without deleting the account or its records.',
    inactive: 'Deactivate customer account access while preserving existing records.',
}

export default function CustomerStatusForm({
    customer,
    onSuccess,
    onRefresh,
    onBusyChange,
}) {
    const [status, setStatus] = useState(customer.status)
    const [confirmed, setConfirmed] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(null)
    const [requiresRefresh, setRequiresRefresh] = useState(false)

    const lock = useRef(false)

    const changed = status !== customer.status

    async function submit(event) {
        event.preventDefault()

        if (
            lock.current
            || !changed
            || !confirmed
            || requiresRefresh
        ) {
            return
        }

        lock.current = true
        setBusy(true)
        setError(null)
        onBusyChange?.(true)

        let result

        try {
            result = await customersApi.changeStatus(
                customer.id,
                status,
                customer.status,
            )

            if (
                result?.customer?.id !== customer.id
                || result?.customer?.status !== status
                || result?.changed !== true
            ) {
                throw new Error(
                    'The account update could not be confirmed.',
                )
            }
        } catch (requestError) {
            setError(customerError(requestError))
            setRequiresRefresh(true)
        } finally {
            lock.current = false
            setBusy(false)
            onBusyChange?.(false)
        }

        if (
            result?.customer?.id === customer.id
            && result?.customer?.status === status
            && result?.changed === true
        ) {
            onSuccess?.(result)
        }
    }

    return (
        <form className="customer-status-form" onSubmit={submit}>
            <div>
                <h3>Account status</h3>
                <p>
                    Current status: <strong>{formatStatus(customer.status)}</strong>
                </p>
            </div>

            <label className="customer-status-select">
                <span>New account status</span>

                <select
                    value={status}
                    disabled={busy || requiresRefresh}
                    onChange={(event) => {
                        setStatus(event.target.value)
                        setConfirmed(false)
                        setError(null)
                    }}
                >
                    {CUSTOMER_STATUSES.map((value) => (
                        <option key={value} value={value}>
                            {formatStatus(value)}
                        </option>
                    ))}
                </select>
            </label>

            {changed && (
                <>
                    <div className="customer-status-warning">
                        <strong>{formatStatus(status)} account</strong>

                        <p>{descriptions[status]}</p>

                        <p>
                            Changing the status invalidates existing authentication
                            sessions, authentication codes and password reset tokens.
                            Order, payment and registration records are preserved.
                        </p>
                    </div>

                    <label className="customer-status-confirm">
                        <input
                            type="checkbox"
                            checked={confirmed}
                            disabled={busy || requiresRefresh}
                            onChange={(event) => setConfirmed(event.target.checked)}
                        />

                        <span>
                            I confirm this account status change.
                        </span>
                    </label>
                </>
            )}

            {error && (
                <div className="customer-status-error" role="alert">
                    {error}

                    <p>
                        Refresh the customer profile to verify the current status
                        before attempting another update.
                    </p>
                </div>
            )}

            <div className="customer-status-actions">
                <Button
                    type="submit"
                    variant={status === 'active' ? 'primary' : 'danger'}
                    loading={busy}
                    disabled={
                        !changed
                        || !confirmed
                        || requiresRefresh
                    }
                >
                    Update account status
                </Button>

                {requiresRefresh && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onRefresh}
                        disabled={busy}
                    >
                        Refresh profile
                    </Button>
                )}
            </div>
        </form>
    )
}