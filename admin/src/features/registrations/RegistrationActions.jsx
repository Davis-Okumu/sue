import { useRef, useState } from 'react'

import Button from '../../components/common/Button.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'

import registrationsApi from './registrations.api.js'

import {
    getActionEligibility,
    errorMessage,
} from './registrations.utils.js'

import './RegistrationActions.css'

const ACTION_LABELS = {
    confirm: 'Confirm registration',
    complete: 'Complete registration',
    cancel: 'Cancel registration',
}

export default function RegistrationActions({
    registration,
    paymentResource,
    onChanged,
    onBusyChange,
}) {
    const lock = useRef(false)

    const [action, setAction] = useState(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const [uncertain, setUncertain] = useState(false)

    const eligibility = getActionEligibility(
        registration,
        paymentResource.data,
    )

    const blocked = busy
        || uncertain
        || paymentResource.loading
        || Boolean(paymentResource.error)

    async function execute() {
        if (lock.current || !action || blocked || !eligibility[action]) {
            throw new Error('Refresh the registration before proceeding.')
        }

        lock.current = true
        setBusy(true)
        onBusyChange(true)
        setError('')

        try {
            await registrationsApi.transition(registration.id, action)
            setAction(null)
            onChanged()
        } catch (failure) {
            setError(errorMessage(failure))

            const status = Number(failure?.status ?? 0)

            if (!status || status >= 500) {
                setUncertain(true)
            }

            throw failure
        } finally {
            lock.current = false
            setBusy(false)
            onBusyChange(false)
        }
    }

    return (
        <section className="reg-lifecycle">
            <h2>Registration actions</h2>

            <p>
                All actions are subject to server-side payment,
                capacity and lifecycle validation.
            </p>

            {eligibility.reason && (
                <p className="reg-notice">{eligibility.reason}</p>
            )}

            {paymentResource.loading && (
                <p role="status">Checking payment eligibility...</p>
            )}

            {paymentResource.error && (
                <p role="alert" className="reg-error">
                    {errorMessage(paymentResource.error)}
                </p>
            )}

            {paymentResource.data &&
                paymentResource.data.pagination.total >
                    paymentResource.data.items.length && (
                    <p className="reg-notice">
                        More than 100 payment records exist.
                        Actions are disabled because the complete
                        payment history could not be checked.
                    </p>
                )}

            <div className="reg-inline-actions">
                {Object.entries(ACTION_LABELS).map(([key, label]) => (
                    <Button
                        key={key}
                        variant={key === 'cancel' ? 'danger' : 'primary'}
                        disabled={blocked || !eligibility[key]}
                        onClick={() => {
                            setError('')
                            setAction(key)
                        }}
                    >
                        {label}
                    </Button>
                ))}
            </div>

            {error && (
                <p role="alert" className="reg-error">{error}</p>
            )}

            {(error || paymentResource.error || uncertain) && (
                <div className="reg-inline-actions">
                    {uncertain && (
                        <p className="reg-notice">
                            The previous action outcome is uncertain.
                            Reload the current registration before
                            attempting another action.
                        </p>
                    )}

                    <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                            setAction(null)
                            onChanged()
                        }}
                    >
                        Reload registration
                    </Button>
                </div>
            )}

            <ConfirmDialog
                open={Boolean(action)}
                title={ACTION_LABELS[action] ?? 'Registration action'}
                description={
                    `Apply this action to registration ${registration.registrationNumber}? ` +
                    'This changes the registration lifecycle but does not settle or refund a payment.'
                }
                confirmLabel={ACTION_LABELS[action] ?? 'Confirm'}
                danger={action === 'cancel'}
                busy={busy}
                onConfirm={execute}
                onClose={() => {
                    if (!lock.current) setAction(null)
                }}
            />
        </section>
    )
}
