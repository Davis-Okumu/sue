import {
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import { AlertTriangle } from 'lucide-react'

import Button from '../common/Button.jsx'

import './ConfirmDialog.css'

function ConfirmDialogContent({
    title = 'Confirm action',
    description = 'Are you sure you want to continue?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    danger = false,
    busy = false,
    onConfirm,
    onClose,
}) {
    const dialogRef = useRef(null)
    const pendingRef = useRef(false)
    const mountedRef = useRef(false)

    const [pending, setPending] = useState(false)
    const [error, setError] = useState('')

    const titleId = useId()
    const descriptionId = useId()

    const working = busy || pending

    useEffect(() => {
        mountedRef.current = true

        const dialog = dialogRef.current

        if (dialog && !dialog.open) {
            dialog.showModal()
        }

        return () => {
            mountedRef.current = false

            if (dialog?.open) {
                dialog.close()
            }
        }
    }, [])

    function handleClose() {
        if (working || pendingRef.current) {
            return
        }

        onClose?.()
    }

    async function handleConfirm() {
        if (
            working ||
            pendingRef.current ||
            typeof onConfirm !== 'function'
        ) {
            return
        }

        pendingRef.current = true
        setPending(true)
        setError('')

        try {
            await onConfirm()

            if (mountedRef.current) {
                onClose?.()
            }
        } catch (requestError) {
            if (mountedRef.current) {
                setError(
                    requestError?.message ||
                    'The operation could not be completed.',
                )
            }
        } finally {
            pendingRef.current = false

            if (mountedRef.current) {
                setPending(false)
            }
        }
    }

    return (
        <dialog
            ref={dialogRef}
            className="sue-confirm-dialog"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            aria-busy={working}
            onCancel={(event) => {
                event.preventDefault()
                handleClose()
            }}
        >
            <div className="sue-confirm-content">
                <div
                    className={[
                        'sue-confirm-icon',
                        danger ? 'sue-confirm-danger' : '',
                    ].filter(Boolean).join(' ')}
                >
                    <AlertTriangle
                        size={25}
                        aria-hidden="true"
                    />
                </div>

                <h2 id={titleId}>{title}</h2>

                <p id={descriptionId}>{description}</p>

                {error && (
                    <div
                        className="sue-confirm-error"
                        role="alert"
                    >
                        {error}
                    </div>
                )}

                <div className="sue-confirm-actions">
                    <Button
                        variant="outline"
                        disabled={working}
                        onClick={handleClose}
                        autoFocus
                    >
                        {cancelLabel}
                    </Button>

                    <Button
                        variant={danger ? 'danger' : 'primary'}
                        loading={working}
                        disabled={typeof onConfirm !== 'function'}
                        onClick={handleConfirm}
                    >
                        {confirmLabel}
                    </Button>
                </div>
            </div>
        </dialog>
    )
}

export default function ConfirmDialog({
    open,
    ...props
}) {
    if (!open) {
        return null
    }

    return <ConfirmDialogContent {...props} />
}
