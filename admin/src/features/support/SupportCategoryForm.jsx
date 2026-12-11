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
    createCategoryForm,
    validateCategoryForm,
} from './support.validation.js'

import {
    createSupportSlug,
    formatSupportDate,
} from './support.utils.js'

import './SupportCategoryForm.css'

function FormField({ label, error, children }) {
    return (
        <label className="support-category-form-field">
            <span>{label}</span>

            {children}

            {error && (
                <small
                    className="support-category-form-field-error"
                    role="alert"
                >
                    {error}
                </small>
            )}
        </label>
    )
}

function CategoryEditor({
    record,
    mode,
    readOnly,
    busy,
    mutationError,
    onSave,
    onClose,
}) {
    const [form, setForm] = useState(
        () => createCategoryForm(record),
    )

    const [errors, setErrors] = useState({})

    const [automaticSlug, setAutomaticSlug] = useState(
        mode === 'create',
    )

    function updateField(name, value) {
        setForm((previous) => {
            const next = {
                ...previous,
                [name]: value,
            }

            if (name === 'title' && automaticSlug) {
                next.slug = createSupportSlug(value)
            }

            if (name === 'isActive' && value === false) {
                next.isFeatured = false
            }

            return next
        })

        setErrors((previous) => ({
            ...previous,
            [name]: undefined,
            form: undefined,
            ...(name === 'title' && automaticSlug
                ? { slug: undefined }
                : {}),
            ...(name === 'isActive'
                ? { isFeatured: undefined }
                : {}),
        }))
    }

    function regenerateSlug() {
        setAutomaticSlug(true)
        updateField('slug', createSupportSlug(form.title))
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (readOnly || busy) return

        const result = validateCategoryForm(form)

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
            className="support-category-form-editor"
            onSubmit={handleSubmit}
        >
            <div className="support-category-form-body">
                <section className="support-category-form-section">
                    <h3>Category information</h3>

                    <p>
                        Define how this support topic appears
                        in the knowledge base.
                    </p>

                    <FormField
                        label="Category title"
                        error={errors.title}
                    >
                        <input
                            type="text"
                            value={form.title}
                            disabled={readOnly || busy}
                            placeholder="e.g. Orders and delivery"
                            aria-invalid={Boolean(errors.title)}
                            onChange={(event) =>
                                updateField('title', event.target.value)
                            }
                        />
                    </FormField>

                    <FormField
                        label="Slug"
                        error={errors.slug}
                    >
                        <input
                            type="text"
                            value={form.slug}
                            disabled={readOnly || busy}
                            placeholder="orders-and-delivery"
                            aria-invalid={Boolean(errors.slug)}
                            onChange={(event) => {
                                setAutomaticSlug(false)
                                updateField('slug', event.target.value)
                            }}
                        />
                    </FormField>

                    {!readOnly && (
                        <div className="support-category-form-slug">
                            <small>
                                Use a unique URL-friendly identifier.
                                Changing an existing slug may affect
                                customer-facing links.
                            </small>

                            <button
                                type="button"
                                disabled={busy || !form.title.trim()}
                                onClick={regenerateSlug}
                            >
                                Generate slug
                            </button>
                        </div>
                    )}

                    <FormField
                        label="Description"
                        error={errors.description}
                    >
                        <textarea
                            rows={5}
                            value={form.description}
                            disabled={readOnly || busy}
                            placeholder="Describe this support category"
                            aria-invalid={Boolean(errors.description)}
                            onChange={(event) =>
                                updateField(
                                    'description',
                                    event.target.value,
                                )
                            }
                        />
                    </FormField>

                    <FormField
                        label="Icon identifier"
                        error={errors.icon}
                    >
                        <input
                            type="text"
                            value={form.icon}
                            disabled={readOnly || busy}
                            placeholder="e.g. package"
                            aria-invalid={Boolean(errors.icon)}
                            onChange={(event) =>
                                updateField('icon', event.target.value)
                            }
                        />
                    </FormField>

                    <small className="support-category-form-hint">
                        Use an icon identifier supported by
                        the customer-facing website.
                    </small>
                </section>

                <section className="support-category-form-section">
                    <h3>Visibility and ordering</h3>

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
                            onChange={(event) =>
                                updateField(
                                    'sortOrder',
                                    event.target.value,
                                )
                            }
                        />
                    </FormField>

                    <label className="support-category-form-checkbox">
                        <input
                            type="checkbox"
                            checked={form.isActive === true}
                            disabled={readOnly || busy}
                            onChange={(event) =>
                                updateField(
                                    'isActive',
                                    event.target.checked,
                                )
                            }
                        />

                        <span>
                            <strong>Active category</strong>

                            <small>
                                Enable this support category
                                for customer-facing use.
                            </small>
                        </span>
                    </label>

                    {errors.isActive && (
                        <small
                            className="support-category-form-field-error"
                            role="alert"
                        >
                            {errors.isActive}
                        </small>
                    )}

                    <label className="support-category-form-checkbox">
                        <input
                            type="checkbox"
                            checked={form.isFeatured === true}
                            disabled={
                                readOnly ||
                                busy ||
                                !form.isActive
                            }
                            onChange={(event) =>
                                updateField(
                                    'isFeatured',
                                    event.target.checked,
                                )
                            }
                        />

                        <span>
                            <strong>Featured category</strong>

                            <small>
                                Highlight this category.
                                Only active categories can be featured.
                            </small>
                        </span>
                    </label>

                    {errors.isFeatured && (
                        <small
                            className="support-category-form-field-error"
                            role="alert"
                        >
                            {errors.isFeatured}
                        </small>
                    )}

                    {!form.isActive && (
                        <p className="support-category-form-hint">
                            Featured status is unavailable
                            while the category is inactive.
                        </p>
                    )}
                </section>

                {record && (
                    <section className="support-category-form-section">
                        <h3>Record information</h3>

                        <dl className="support-category-form-metadata">
                            <div>
                                <dt>Category ID</dt>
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
                        className="support-category-form-error"
                        role="alert"
                    >
                        {errors.form || mutationError}
                    </div>
                )}
            </div>

            <footer className="support-category-form-footer">
                <button
                    type="button"
                    disabled={busy}
                    onClick={onClose}
                >
                    {readOnly ? 'Close' : 'Cancel'}
                </button>

                {!readOnly && (
                    <button
                        type="submit"
                        className="support-category-form-primary"
                        disabled={busy}
                    >
                        {busy
                            ? 'Saving...'
                            : mode === 'create'
                                ? 'Create category'
                                : 'Save changes'}
                    </button>
                )}
            </footer>
        </form>
    )
}

export default function SupportCategoryForm({
    mode = 'view',
    categoryId = null,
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
        'categories',
        categoryId,
        !creating && Boolean(categoryId),
    )

    const {
        busy,
        errorMessage: mutationError,
        create,
        update,
        clearError,
    } = useSupportResourceActions('categories')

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
        ? 'Create support category'
        : readOnly
            ? 'Support category details'
            : 'Edit support category'

    return (
        <dialog
            ref={dialogRef}
            className="support-category-form"
            aria-labelledby="support-category-form-title"
            onCancel={handleCancel}
        >
            <div className="support-category-form-layout">
                <header className="support-category-form-header">
                    <div>
                        <span className="support-category-form-eyebrow">
                            Customer support
                        </span>

                        <h2 id="support-category-form-title">
                            {title}
                        </h2>
                    </div>

                    <button
                        type="button"
                        className="support-category-form-close"
                        aria-label="Close category form"
                        disabled={busy}
                        onClick={requestClose}
                    >
                        &times;
                    </button>
                </header>

                {creating && !canManage ? (
                    <div
                        className="support-category-form-feedback"
                        role="alert"
                    >
                        <h3>Access restricted</h3>
                        <p>You cannot create support categories.</p>
                        <button
                            type="button"
                            onClick={requestClose}
                        >
                            Close
                        </button>
                    </div>
                ) : !creating && loading ? (
                    <div
                        className="support-category-form-feedback"
                        role="status"
                    >
                        Loading category details...
                    </div>
                ) : !creating && error ? (
                    <div
                        className="support-category-form-feedback"
                        role="alert"
                    >
                        <h3>Unable to load category</h3>
                        <p>{errorMessage}</p>

                        <button type="button" onClick={reload}>
                            Try again
                        </button>
                    </div>
                ) : !creating && !record ? (
                    <div className="support-category-form-feedback">
                        <h3>Category unavailable</h3>

                        <button
                            type="button"
                            onClick={requestClose}
                        >
                            Close
                        </button>
                    </div>
                ) : (
                    <CategoryEditor
                        key={record?.id ?? 'new'}
                        record={record}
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