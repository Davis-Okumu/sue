import { useState } from 'react'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'

import {
    allowedStatuses,
    errorMessage,
    label,
    publicationIssue,
} from './programs.utils.js'

import './ProgramStatusForm.css'

export default function ProgramStatusForm({
    program,
    busy,
    error,
    disabled,
    onChange,
}) {
    const [status, setStatus] = useState('')
    const [confirm, setConfirm] = useState(false)

    const options = allowedStatuses(program)

    const publicationError = status === 'published'
        ? publicationIssue(program)
        : ''

    async function submit(event) {
        event.preventDefault()

        if (
            disabled ||
            busy ||
            !confirm ||
            !options.includes(status) ||
            publicationError
        ) {
            return
        }

        await onChange(status)

        setStatus('')
        setConfirm(false)
    }

    return (
        <form className="program-status-form" onSubmit={submit}>
            <h3>Publication status</h3>

            <div className="program-status-current">
                <span>Current status</span>
                <StatusBadge status={program.status} />
            </div>

            {options.length === 0 ? (
                <p>
                    No status changes are currently available.
                    Existing registrations or program history may restrict
                    lifecycle operations.
                </p>
            ) : (
                <>
                    <label htmlFor="program-next-status">
                        New status
                    </label>

                    <select
                        id="program-next-status"
                        value={status}
                        disabled={disabled || busy}
                        onChange={event => {
                            setStatus(event.target.value)
                            setConfirm(false)
                        }}
                    >
                        <option value="">Select status</option>

                        {options.map(value => (
                            <option key={value} value={value}>
                                {label(value)}
                            </option>
                        ))}
                    </select>

                    {status && (
                        <label className="program-status-confirm">
                            <input
                                type="checkbox"
                                checked={confirm}
                                disabled={disabled || busy}
                                onChange={event => setConfirm(event.target.checked)}
                            />

                            <span>
                                Confirm changing this program to {label(status)}.
                                Non-published statuses close registration.
                                Some statuses also remove featured placement.
                            </span>
                        </label>
                    )}

                    {publicationError && (
                        <p className="program-status-error">
                            {publicationError}
                        </p>
                    )}

                    <Button
                        type="submit"
                        loading={busy}
                        disabled={
                            disabled ||
                            !confirm ||
                            !status ||
                            Boolean(publicationError)
                        }
                    >
                        Update status
                    </Button>
                </>
            )}

            {error && (
                <p className="program-status-error" role="alert">
                    {errorMessage(error)}
                </p>
            )}
        </form>
    )
}
