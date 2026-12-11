import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    useSupportRecord,
    useSupportMessageActions,
} from './useSupport.js'

import {
    formatSupportDate,
    getSupportStatusLabel,
    getSupportStatusTone,
    getMessageTransitions,
} from './support.utils.js'

import './SupportMessageDetails.css'

/* =========================================================
   DISPLAY FIELD
========================================================= */

function DetailField({
    label,
    value,
}) {
    return (
        <div className="support-message-details-field">
            <dt>{label}</dt>

            <dd>
                {value === null ||
                value === undefined ||
                value === ''
                    ? '-'
                    : value}
            </dd>
        </div>
    )
}

/* =========================================================
   STATUS ACTION LABELS
========================================================= */

function getActionLabel(current, next) {
    if (next === 'new') {
        return 'Mark as new'
    }

    if (next === 'read') {
        return current === 'resolved'
            ? 'Reopen message'
            : 'Mark as read'
    }

    if (next === 'resolved') {
        return 'Mark as resolved'
    }

    return getSupportStatusLabel(next)
}

/* =========================================================
   STATUS BADGE
========================================================= */

function DetailStatus({ status }) {
    return (
        <span
            className="support-message-details-status"
            data-tone={getSupportStatusTone(status)}
        >
            {getSupportStatusLabel(status)}
        </span>
    )
}

/* =========================================================
   MESSAGE DETAILS
========================================================= */

export default function SupportMessageDetails({
    messageId,
    canManage = true,
    onClose,
    onChanged,
}) {
    const dialogRef = useRef(null)
    const busyRef = useRef(false)

    const {
        record,
        loading,
        error,
        errorMessage,
        reload,
    } = useSupportRecord(
        'messages',
        messageId,
        Boolean(messageId),
    )

    const {
        busy,
        errorMessage: mutationError,
        changeStatus,
        clearError,
    } = useSupportMessageActions()

    const [pendingStatus, setPendingStatus] = useState(null)
    const [updatedRecord, setUpdatedRecord] = useState(null)
    const [success, setSuccess] = useState('')

    const currentRecord = updatedRecord ?? record

    busyRef.current = busy

    useEffect(() => {
        const dialog = dialogRef.current
        const previousFocus = document.activeElement

        if (!dialog) {
            return undefined
        }

        if (!dialog.open) {
            dialog.showModal()
        }

        return () => {
            if (dialog.open) {
                dialog.close()
            }

            if (
                previousFocus instanceof HTMLElement &&
                previousFocus.isConnected
            ) {
                previousFocus.focus()
            }
        }
    }, [])

    function requestClose() {
        if (busyRef.current) {
            return
        }

        onClose?.()
    }

    function handleCancel(event) {
        event.preventDefault()

        if (busyRef.current) {
            return
        }

        if (pendingStatus) {
            setPendingStatus(null)
            clearError()
            return
        }

        requestClose()
    }

    function refreshRecord() {
        setUpdatedRecord(null)
        setPendingStatus(null)
        setSuccess('')
        clearError()
        reload()
    }

    function requestStatus(status) {
        if (
            !canManage ||
            busy ||
            !currentRecord ||
            !getMessageTransitions(
                currentRecord.status,
            ).includes(status)
        ) {
            return
        }

        clearError()
        setSuccess('')
        setPendingStatus(status)
    }

    async function confirmStatus() {
        if (
            !canManage ||
            busy ||
            !currentRecord ||
            !pendingStatus
        ) {
            return
        }

        let result

        try {
            result = await changeStatus(
                currentRecord,
                pendingStatus,
            )
        } catch {
            // The mutation hook exposes the server error.
            // Do not retry automatically or assume success.
            return
        }

        setUpdatedRecord(result)
        setPendingStatus(null)

        setSuccess(
            `Status updated to ${getSupportStatusLabel(result.status).toLowerCase()}.`,
        )

        onChanged?.(result)
    }

    const transitions = currentRecord
        ? getMessageTransitions(currentRecord.status)
        : []

    return (
        <dialog
            ref={dialogRef}
            className="support-message-details"
            aria-labelledby="support-message-details-title"
            onCancel={handleCancel}
        >
            <div className="support-message-details-layout">
                <header className="support-message-details-header">
                    <div>
                        <span className="support-message-details-eyebrow">
                            Customer enquiry
                        </span>

                        <h2 id="support-message-details-title">
                            Message details
                        </h2>

                        <p>
                            Reference #{messageId}
                        </p>
                    </div>

                    <button
                        type="button"
                        className="support-message-details-close"
                        disabled={busy}
                        aria-label="Close message details"
                        onClick={requestClose}
                        autoFocus
                    >
                        <svg
                            width="22"
                            height="22"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            aria-hidden="true"
                        >
                            <path d="m6 6 12 12M18 6 6 18" />
                        </svg>
                    </button>
                </header>

                <div
                    className="support-message-details-body"
                    aria-busy={loading || busy}
                >
                    {loading ? (
                        <div
                            className="support-message-details-feedback"
                            role="status"
                        >
                            Loading message details...
                        </div>
                    ) : error ? (
                        <div
                            className="support-message-details-feedback"
                            role="alert"
                        >
                            <h3>Unable to load message</h3>

                            <p>{errorMessage}</p>

                            <button
                                type="button"
                                className="support-message-details-button"
                                onClick={refreshRecord}
                            >
                                Try again
                            </button>
                        </div>
                    ) : !currentRecord ? (
                        <div className="support-message-details-feedback">
                            No message details are available.
                        </div>
                    ) : (
                        <>
                            <section className="support-message-details-subject">
                                <div className="support-message-details-subject-top">
                                    <DetailStatus
                                        status={currentRecord.status}
                                    />

                                    <span>
                                        {formatSupportDate(
                                            currentRecord.createdAt,
                                        )}
                                    </span>
                                </div>

                                <h3>
                                    {currentRecord.subject || 'Customer enquiry'}
                                </h3>

                                <p>
                                    Category: {currentRecord.category || '-'}
                                </p>
                            </section>

                            {success && (
                                <div
                                    className="support-message-details-success"
                                    role="status"
                                >
                                    {success}
                                </div>
                            )}

                            <section className="support-message-details-section">
                                <h3>Sender information</h3>

                                <dl className="support-message-details-grid">
                                    <DetailField
                                        label="Full name"
                                        value={currentRecord.name}
                                    />

                                    <DetailField
                                        label="Email address"
                                        value={currentRecord.email}
                                    />

                                    <DetailField
                                        label="Phone number"
                                        value={currentRecord.phone}
                                    />

                                    <DetailField
                                        label="Customer ID"
                                        value={
                                            currentRecord.customerId ??
                                            'Guest enquiry'
                                        }
                                    />
                                </dl>
                            </section>

                            <section className="support-message-details-section">
                                <h3>Original message</h3>

                                <div className="support-message-details-message">
                                    {currentRecord.message || '-'}
                                </div>

                                <p className="support-message-details-note">
                                    This is the original customer
                                    submission and cannot be edited.
                                </p>
                            </section>

                            <section className="support-message-details-section">
                                <h3>Privacy acknowledgement</h3>

                                <dl className="support-message-details-grid">
                                    <DetailField
                                        label="Acknowledged at"
                                        value={formatSupportDate(
                                            currentRecord.privacyAcceptedAt,
                                        )}
                                    />

                                    <DetailField
                                        label="Policy version"
                                        value={
                                            currentRecord.privacyPolicyVersion
                                        }
                                    />
                                </dl>
                            </section>

                            <section className="support-message-details-section">
                                <h3>Record information</h3>

                                <dl className="support-message-details-grid">
                                    <DetailField
                                        label="Message ID"
                                        value={currentRecord.id}
                                    />

                                    <DetailField
                                        label="Current status"
                                        value={getSupportStatusLabel(
                                            currentRecord.status,
                                        )}
                                    />

                                    <DetailField
                                        label="Received at"
                                        value={formatSupportDate(
                                            currentRecord.createdAt,
                                        )}
                                    />

                                    <DetailField
                                        label="Last updated"
                                        value={formatSupportDate(
                                            currentRecord.updatedAt,
                                        )}
                                    />
                                </dl>
                            </section>

                            <section className="support-message-details-section">
                                <h3>Manage message status</h3>

                                {!canManage ? (
                                    <p className="support-message-details-note">
                                        You have read-only access
                                        to this message.
                                    </p>
                                ) : (
                                    <>
                                        <p className="support-message-details-note">
                                            Status changes do not
                                            modify the original message
                                            or send a reply to the customer.
                                        </p>

                                        <div className="support-message-details-actions">
                                            {transitions.map((status) => (
                                                <button
                                                    key={status}
                                                    type="button"
                                                    className={
                                                        status === 'resolved'
                                                            ? 'support-message-details-button support-message-details-button--primary'
                                                            : 'support-message-details-button'
                                                    }
                                                    disabled={
                                                        busy ||
                                                        pendingStatus !== null
                                                    }
                                                    onClick={() => requestStatus(status)}
                                                >
                                                    {getActionLabel(
                                                        currentRecord.status,
                                                        status,
                                                    )}
                                                </button>
                                            ))}
                                        </div>

                                        {transitions.length === 0 && (
                                            <p className="support-message-details-note">
                                                No status changes are available.
                                            </p>
                                        )}

                                        {pendingStatus && (
                                            <div className="support-message-details-confirmation">
                                                <strong>
                                                    Confirm status change
                                                </strong>

                                                <p>
                                                    Change this message from
                                                    {' '}
                                                    <b>
                                                        {getSupportStatusLabel(
                                                            currentRecord.status,
                                                        )}
                                                    </b>
                                                    {' to '}
                                                    <b>
                                                        {getSupportStatusLabel(
                                                            pendingStatus,
                                                        )}
                                                    </b>
                                                    ?
                                                </p>

                                                <div className="support-message-details-actions">
                                                    <button
                                                        type="button"
                                                        className="support-message-details-button"
                                                        disabled={busy}
                                                        onClick={() => {
                                                            setPendingStatus(null)
                                                            clearError()
                                                        }}
                                                    >
                                                        Cancel
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="support-message-details-button support-message-details-button--primary"
                                                        disabled={busy}
                                                        onClick={confirmStatus}
                                                    >
                                                        {busy
                                                            ? 'Updating...'
                                                            : 'Confirm change'}
                                                    </button>
                                                </div>
                                            </div>
                                        )}

                                        {mutationError && (
                                            <div
                                                className="support-message-details-error"
                                                role="alert"
                                            >
                                                <p>{mutationError}</p>

                                                <button
                                                    type="button"
                                                    className="support-message-details-button"
                                                    disabled={busy}
                                                    onClick={refreshRecord}
                                                >
                                                    Reload current record
                                                </button>
                                            </div>
                                        )}
                                    </>
                                )}
                            </section>
                        </>
                    )}
                </div>

                <footer className="support-message-details-footer">
                    <button
                        type="button"
                        className="support-message-details-button"
                        disabled={busy || loading}
                        onClick={refreshRecord}
                    >
                        Refresh details
                    </button>

                    <button
                        type="button"
                        className="support-message-details-button"
                        disabled={busy}
                        onClick={requestClose}
                    >
                        Close
                    </button>
                </footer>
            </div>
        </dialog>
    )
}