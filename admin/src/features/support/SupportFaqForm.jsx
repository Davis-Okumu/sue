import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    useSupportRecord,
    useSupportResourceActions,
} from './useSupport.js'

import {
    createFaqForm,
    validateFaqForm,
} from './support.validation.js'

import {
    formatSupportDate,
} from './support.utils.js'

import './SupportFaqForm.css'

function FormField({
    label,
    error,
    children,
}) {
    return (
        <label className="support-faq-form-field">
            <span>{label}</span>

            {children}

            {error && (
                <small
                    className="support-faq-form-field-error"
                    role="alert"
                >
                    {error}
                </small>
            )}
        </label>
    )
}

function FaqEditor({
    record,
    mode,
    readOnly,
    busy,
    mutationError,
    onSave,
    onClose,
}) {
    const [form, setForm] = useState(
        () => createFaqForm(record),
    )

    const [errors, setErrors] = useState({})

    function updateField(name, value) {
        setForm((previous) => ({
            ...previous,
            [name]: value,
        }))

        setErrors((previous) => ({
            ...previous,
            [name]: undefined,
            form: undefined,
        }))
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (readOnly || busy) return

        const result = validateFaqForm(form)

        setErrors(result.errors)

        if (!result.valid) return

        try {
            await onSave(form)
        } catch (error) {
            if (
                error?.errors &&
                typeof error.errors === 'object'
            ) {
                setErrors(error.errors)
            }
        }
    }

    return (
        <form
            className="support-faq-form-editor"
            onSubmit={handleSubmit}
        >
            <div className="support-faq-form-body">
                <section className="support-faq-form-section">
                    <h3>FAQ content</h3>

                    <p>
                        Enter a clear question and an accurate
                        answer for customers.
                    </p>

                    <FormField
                        label="Category"
                        error={errors.category}
                    >
                        <input
                            type="text"
                            value={form.category}
                            disabled={readOnly || busy}
                            placeholder="e.g. Delivery and shipping"
                            aria-invalid={Boolean(errors.category)}
                            onChange={(event) => updateField(
                                'category',
                                event.target.value,
                            )}
                        />
                    </FormField>

                    <FormField
                        label="Question"
                        error={errors.question}
                    >
                        <textarea
                            rows={3}
                            value={form.question}
                            disabled={readOnly || busy}
                            placeholder="Enter the frequently asked question"
                            aria-invalid={Boolean(errors.question)}
                            onChange={(event) => updateField(
                                'question',
                                event.target.value,
                            )}
                        />
                    </FormField>

                    <FormField
                        label="Answer"
                        error={errors.answer}
                    >
                        <textarea
                            rows={9}
                            value={form.answer}
                            disabled={readOnly || busy}
                            placeholder="Provide a helpful answer"
                            aria-invalid={Boolean(errors.answer)}
                            onChange={(event) => updateField(
                                'answer',
                                event.target.value,
                            )}
                        />
                    </FormField>

                    <small className="support-faq-form-hint">
                        FAQ content is displayed as text
                        in this administrative interface.
                    </small>
                </section>

                <section className="support-faq-form-section">
                    <h3>Display and publication</h3>

                    <FormField
                        label="Display order"
                        error={errors.sortOrder}
                    >
                        <input
                            type="number"
                            step="1"
                            min="-2147483648"
                            max="2147483647"
                            value={form.sortOrder}
                            disabled={readOnly || busy}
                            aria-invalid={Boolean(errors.sortOrder)}
                            onChange={(event) => updateField(
                                'sortOrder',
                                event.target.value,
                            )}
                        />
                    </FormField>

                    <label className="support-faq-form-checkbox">
                        <input
                            type="checkbox"
                            checked={form.isPublished === true}
                            disabled={readOnly || busy}
                            onChange={(event) => updateField(
                                'isPublished',
                                event.target.checked,
                            )}
                        />

                        <span>
                            <strong>Published</strong>

                            <small>
                                Make this FAQ available
                                to customers.
                            </small>
                        </span>
                    </label>

                    {errors.isPublished && (
                        <p
                            className="support-faq-form-field-error"
                            role="alert"
                        >
                            {errors.isPublished}
                        </p>
                    )}
                </section>

                {record && (
                    <section className="support-faq-form-section">
                        <h3>Record information</h3>

                        <dl className="support-faq-form-metadata">
                            <div>
                                <dt>FAQ ID</dt>
                                <dd>{record.id}</dd>
                            </div>

                            <div>
                                <dt>Created</dt>
                                <dd>
                                    {formatSupportDate(record.createdAt)}
                                </dd>
                            </div>

                            <div>
                                <dt>Last updated</dt>
                                <dd>
                                    {formatSupportDate(record.updatedAt)}
                                </dd>
                            </div>
                        </dl>
                    </section>
                )}

                {(errors.form || mutationError) && (
                    <div
                        className="support-faq-form-error"
                        role="alert"
                    >
                        {errors.form || mutationError}
                    </div>
                )}
            </div>

            <footer className="support-faq-form-footer">
                <button
                    type="button"
                    className="support-faq-form-button"
                    disabled={busy}
                    onClick={onClose}
                >
                    {readOnly ? 'Close' : 'Cancel'}
                </button>

                {!readOnly && (
                    <button
                        type="submit"
                        className="support-faq-form-button support-faq-form-button--primary"
                        disabled={busy}
                    >
                        {busy
                            ? 'Saving...'
                            : mode === 'create'
                                ? 'Create FAQ'
                                : 'Save changes'}
                    </button>
                )}
            </footer>
        </form>
    )
}

export default function SupportFaqForm({
    mode = 'view',
    faqId = null,
    canManage = false,
    onClose,
    onSaved,
}) {
    const dialogRef = useRef(null)
    const busyRef = useRef(false)

    const creating = mode === 'create'

    const readOnly =
        !canManage ||
        mode === 'view' ||
        !['create', 'edit'].includes(mode)

    const {
        record,
        loading,
        error,
        errorMessage,
        reload,
    } = useSupportRecord(
        'faqs',
        faqId,
        !creating && Boolean(faqId),
    )

    const {
        busy,
        errorMessage: mutationError,
        create,
        update,
        clearError,
    } = useSupportResourceActions('faqs')

    busyRef.current = busy

    useEffect(() => {
        const dialog = dialogRef.current
        const previousFocus = document.activeElement

        if (!dialog) return undefined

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
        if (busyRef.current) return

        onClose?.()
    }

    function handleCancel(event) {
        event.preventDefault()
        requestClose()
    }

    async function handleSave(form) {
        if (readOnly || busy) return

        clearError()

        const result = creating
            ? await create(form)
            : await update(record, form)

        onSaved?.(result)
    }

    const title = creating
        ? 'Create FAQ'
        : readOnly
            ? 'FAQ details'
            : 'Edit FAQ'

    return (
        <dialog
            ref={dialogRef}
            className="support-faq-form"
            aria-labelledby="support-faq-form-title"
            onCancel={handleCancel}
        >
            <div className="support-faq-form-layout">
                <header className="support-faq-form-header">
                    <div>
                        <span className="support-faq-form-eyebrow">
                            Customer support
                        </span>

                        <h2 id="support-faq-form-title">
                            {title}
                        </h2>
                    </div>

                    <button
                        type="button"
                        className="support-faq-form-close"
                        aria-label="Close FAQ form"
                        disabled={busy}
                        onClick={requestClose}
                    >
                        &times;
                    </button>
                </header>

                {creating && readOnly ? (
                    <div
                        className="support-faq-form-feedback"
                        role="alert"
                    >
                        <h3>Access restricted</h3>

                        <p>
                            You do not have permission
                            to create FAQs.
                        </p>

                        <button
                            type="button"
                            className="support-faq-form-button"
                            onClick={requestClose}
                        >
                            Close
                        </button>
                    </div>
                ) : !creating && loading ? (
                    <div
                        className="support-faq-form-feedback"
                        role="status"
                    >
                        Loading FAQ details...
                    </div>
                ) : !creating && (error || !record) ? (
                    <div
                        className="support-faq-form-feedback"
                        role="alert"
                    >
                        <h3>Unable to load FAQ</h3>

                        <p>
                            {errorMessage ||
                                'The FAQ could not be retrieved.'}
                        </p>

                        <button
                            type="button"
                            className="support-faq-form-button"
                            onClick={reload}
                        >
                            Try again
                        </button>
                    </div>
                ) : (
                    <FaqEditor
                        key={record?.id ?? 'new'}
                        record={creating ? null : record}
                        mode={mode}
                        readOnly={readOnly}
                        busy={busy}
                        mutationError={mutationError}
                        onSave={handleSave}
                        onClose={requestClose}
                    />
                )}
            </div>
        </dialog>
    )
}
