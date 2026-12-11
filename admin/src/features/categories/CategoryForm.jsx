import { useRef, useState } from 'react'

import Button from '../../components/common/Button.jsx'

import {
    createCategoryForm,
    validateCategory,
    buildCategoryPayload,
    safeCategoryImage,
    categoryError,
    categoryFieldErrors,
} from './categories.validation.js'

import './CategoryForm.css'

export default function CategoryForm({
    category,
    onSave,
    onCancel,
}) {
    const editing = Boolean(category)

    const [form, setForm] = useState(
        () => createCategoryForm(category),
    )

    const [errors, setErrors] = useState({})
    const [error, setError] = useState(null)
    const [busy, setBusy] = useState(false)
    const pending = useRef(false)

    function change(key, value) {
        setForm((current) => ({
            ...current,
            [key]: value,
        }))

        setErrors((current) => ({
            ...current,
            [key]: undefined,
        }))
    }

    async function submit(event) {
        event.preventDefault()

        if (pending.current) return

        const nextErrors = validateCategory(form, editing)

        setErrors(nextErrors)
        setError(null)

        if (Object.keys(nextErrors).length) return

        const body = buildCategoryPayload(form, editing)

        if (editing) {
            const original = buildCategoryPayload(
                createCategoryForm(category),
                true,
            )

            for (const key of Object.keys(body)) {
                if (body[key] === original[key]) {
                    delete body[key]
                }
            }

            if (!Object.keys(body).length) {
                setError('No changes to save.')
                return
            }
        }

        pending.current = true
        setBusy(true)

        try {
            await onSave(body)
        } catch (failure) {
            setErrors(categoryFieldErrors(failure))
            setError(categoryError(failure))
        } finally {
            pending.current = false
            setBusy(false)
        }
    }

    function field(key, label, options = {}) {
        const {
            maxLength,
            required = false,
            multiline = false,
            full = false,
            hint,
            inputMode,
            placeholder,
        } = options

        const props = {
            id: `category-field-${key}`,
            value: form[key],
            required,
            maxLength,
            disabled: busy,
            placeholder,
            'aria-invalid': Boolean(errors[key]),
            'aria-describedby': errors[key]
                ? `category-error-${key}`
                : undefined,
            onChange: (event) => change(
                key,
                event.target.value,
            ),
        }

        return (
            <div className={`category-form-field ${
                full ? 'category-field-full' : ''
            }`}>
                <label htmlFor={props.id}>
                    {label}{required ? ' *' : ''}
                </label>

                {multiline ? (
                    <textarea {...props} rows={6} />
                ) : (
                    <input
                        {...props}
                        type="text"
                        inputMode={inputMode}
                    />
                )}

                {hint && <small>{hint}</small>}

                {errors[key] && (
                    <small
                        className="category-field-error"
                        id={`category-error-${key}`}
                    >
                        {errors[key]}
                    </small>
                )}
            </div>
        )
    }

    const image = safeCategoryImage(form.imageUrl)

    return (
        <form
            className="category-editor"
            onSubmit={submit}
            noValidate
        >
            {error && (
                <div className="category-form-error" role="alert">
                    {error}
                </div>
            )}

            <section className="category-form-panel">
                <h3>Category information</h3>

                <div className="category-form-grid">
                    {field('name', 'Category name', {
                        required: true,
                        maxLength: 150,
                        placeholder: 'Enter category name',
                    })}

                    {field('slug', 'URL slug', {
                        required: editing,
                        maxLength: 180,
                        hint: editing
                            ? 'Changing the slug may affect storefront links.'
                            : 'Leave blank to generate from the name.',
                    })}

                    {field('description', 'Description', {
                        full: true,
                        multiline: true,
                        maxLength: 15000,
                    })}
                </div>
            </section>

            <section className="category-form-panel">
                <h3>Category image</h3>

                <div className="category-form-grid">
                    {field('imageUrl', 'Image URL', {
                        full: true,
                        maxLength: 1000,
                        placeholder: 'https://...',
                        hint: 'Enter an existing image URL.',
                    })}

                    {image && (
                        <div className="category-image-preview">
                            <img
                                key={image}
                                src={image}
                                alt="Category image preview"
                                referrerPolicy="no-referrer"
                                onError={(event) => {
                                    event.currentTarget.hidden = true
                                }}
                            />
                        </div>
                    )}
                </div>
            </section>

            <section className="category-form-panel">
                <h3>Display settings</h3>

                <div className="category-form-grid">
                    {field('sortOrder', 'Display order', {
                        required: true,
                        inputMode: 'numeric',
                        maxLength: 10,
                        hint: 'Lower numbers appear first.',
                    })}

                    {!editing && (
                        <label className="category-active-checkbox">
                            <input
                                type="checkbox"
                                checked={form.isActive}
                                disabled={busy}
                                onChange={(event) => change(
                                    'isActive',
                                    event.target.checked,
                                )}
                            />

                            Activate category
                        </label>
                    )}
                </div>

                {editing && (
                    <p className="category-form-hint">
                        Activation and deactivation are managed
                        separately from category details.
                    </p>
                )}
            </section>

            <div className="category-form-actions">
                <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={onCancel}
                >
                    Cancel
                </Button>

                <Button
                    type="submit"
                    loading={busy}
                    disabled={busy}
                >
                    {editing ? 'Save changes' : 'Create category'}
                </Button>
            </div>
        </form>
    )
}