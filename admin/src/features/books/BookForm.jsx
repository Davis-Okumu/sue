import { useRef, useState } from 'react'

import Button from '../../components/common/Button.jsx'
import {
    createBookForm,
    errorMessage,
    fieldErrors,
    safeImageUrl,
} from './books.utils.js'

import {
    validateBook,
    buildBookPayload,
} from './books.validation.js'

import './BookForm.css'

export default function BookForm({
    book,
    categories,
    categoriesLoading,
    categoriesError,
    onSave,
    onCancel,
}) {
    const editing = Boolean(book)
    const [form, setForm] = useState(() => createBookForm(book))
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

        const nextErrors = validateBook(form, { editing })
        const selected = categories.find(
            (category) => category.id === form.categoryId,
        )

        if (
            book?.status === 'published'
            && selected
            && !selected.isActive
            && form.categoryId !== book.categoryId
        ) {
            nextErrors.categoryId =
                'Published books require an active category.'
        }

        setErrors(nextErrors)
        setError(null)

        if (Object.keys(nextErrors).length) return

        pending.current = true
        setBusy(true)

        try {
            const body = buildBookPayload(form)

            if (editing) {
                const original = buildBookPayload(createBookForm(book))

                for (const key of Object.keys(body)) {
                    if (
                        JSON.stringify(body[key])
                        === JSON.stringify(original[key])
                    ) {
                        delete body[key]
                    }
                }

                if (!Object.keys(body).length) {
                    setError('No changes to save.')
                    return
                }
            }

            await onSave(body)
        } catch (failure) {
            setErrors(fieldErrors(failure))
            setError(errorMessage(failure))
        } finally {
            pending.current = false
            setBusy(false)
        }
    }

    function field(key, label, options = {}) {
        const {
            type = 'text',
            maxLength,
            required = false,
            placeholder,
            inputMode,
            multiline = false,
            full = false,
            hint,
        } = options

        const props = {
            id: `book-field-${key}`,
            value: form[key],
            maxLength,
            required,
            placeholder,
            disabled: busy,
            'aria-invalid': Boolean(errors[key]),
            'aria-describedby': errors[key]
                ? `book-error-${key}`
                : undefined,
            onChange: (event) => change(key, event.target.value),
        }

        return (
            <div className={`book-form-field ${full ? 'book-field-full' : ''}`}>
                <label htmlFor={props.id}>
                    {label}{required ? ' *' : ''}
                </label>

                {multiline
                    ? <textarea {...props} rows={5} />
                    : <input {...props} type={type} inputMode={inputMode} />}

                {hint && <small>{hint}</small>}

                {errors[key] && (
                    <small className="book-field-error" id={`book-error-${key}`}>
                        {errors[key]}
                    </small>
                )}
            </div>
        )
    }

    const preview = safeImageUrl(form.coverImage)

    const currentCategoryMissing = form.categoryId
        && !categories.some(
            (category) => category.id === form.categoryId,
        )

    return (
        <form className="book-editor" onSubmit={submit} noValidate>
            <div className="book-editor-notice">
                {editing
                    ? 'Stock and publication status are managed separately.'
                    : 'New books are saved as drafts with zero stock.'}
            </div>

            {error && (
                <div className="book-form-error" role="alert">
                    {error}
                </div>
            )}

            <section className="book-form-section">
                <h3>Basic information</h3>

                <div className="book-form-grid">
                    {field('title', 'Book title', {
                        required: true,
                        maxLength: 255,
                        full: true,
                    })}

                    {field('author', 'Author', {
                        required: true,
                        maxLength: 255,
                    })}

                    {field('isbn', 'ISBN', {
                        maxLength: 20,
                    })}

                    {field('slug', 'URL slug', {
                        required: editing,
                        maxLength: 255,
                        hint: editing
                            ? 'Changing this may affect existing storefront links.'
                            : 'Leave empty to generate from the title.',
                    })}

                    <div className="book-form-field">
                        <label htmlFor="book-category">Category</label>

                        <select
                            id="book-category"
                            value={form.categoryId}
                            disabled={
                                busy
                                || categoriesLoading
                                || Boolean(categoriesError)
                            }
                            onChange={(event) => change(
                                'categoryId',
                                event.target.value,
                            )}
                        >
                            <option value="">Uncategorized</option>

                            {currentCategoryMissing && (
                                <option value={form.categoryId}>
                                    {book?.categoryName || 'Current category'}
                                </option>
                            )}

                            {categories.map((category) => (
                                <option
                                    key={category.id}
                                    value={category.id}
                                    disabled={
                                        book?.status === 'published'
                                        && !category.isActive
                                        && category.id !== book.categoryId
                                    }
                                >
                                    {category.name}
                                    {!category.isActive && ' (inactive)'}
                                </option>
                            ))}
                        </select>

                        {categoriesLoading && <small>Loading categories...</small>}

                        {categoriesError && (
                            <small className="book-field-error">
                                Categories unavailable. Existing selection is preserved.
                            </small>
                        )}

                        {errors.categoryId && (
                            <small className="book-field-error">
                                {errors.categoryId}
                            </small>
                        )}
                    </div>
                </div>
            </section>

            <section className="book-form-section">
                <h3>Descriptions</h3>

                <div className="book-form-grid">
                    {field('shortDescription', 'Short description', {
                        multiline: true,
                        full: true,
                        maxLength: 1000,
                    })}

                    {field('description', 'Full description', {
                        multiline: true,
                        full: true,
                        maxLength: 15000,
                    })}
                </div>
            </section>

            <section className="book-form-section">
                <h3>Pricing</h3>

                <div className="book-form-grid">
                    {field('price', 'Selling price (KES)', {
                        required: true,
                        inputMode: 'decimal',
                        maxLength: 13,
                    })}

                    {field('compareAtPrice', 'Compare-at price (KES)', {
                        inputMode: 'decimal',
                        maxLength: 13,
                        hint: 'Optional. Must not be below the selling price.',
                    })}
                </div>
            </section>

            <section className="book-form-section">
                <h3>Publishing information</h3>

                <div className="book-form-grid">
                    {field('publisher', 'Publisher', { maxLength: 255 })}

                    {field('publicationDate', 'Publication date', {
                        type: 'date',
                    })}

                    {field('pageCount', 'Number of pages', {
                        inputMode: 'numeric',
                        maxLength: 10,
                    })}

                    {field('language', 'Language', {
                        required: true,
                        maxLength: 80,
                    })}

                    {field('format', 'Book format', {
                        maxLength: 80,
                        placeholder: 'Paperback, hardcover, etc.',
                    })}
                </div>
            </section>

            <section className="book-form-section">
                <h3>Book images</h3>

                <div className="book-form-grid">
                    {field('coverImage', 'Cover image URL', {
                        full: true,
                        maxLength: 1000,
                        placeholder: 'https://...',
                    })}

                    {preview && (
                        <div className="book-cover-preview">
                            <img
                                key={preview}
                                src={preview}
                                alt="Book cover preview"
                                referrerPolicy="no-referrer"
                                onError={(event) => {
                                    event.currentTarget.hidden = true
                                }}
                            />
                        </div>
                    )}

                    {field('images', 'Additional image URLs', {
                        multiline: true,
                        full: true,
                        hint: 'One URL per line. Maximum 20 images.',
                    })}
                </div>
            </section>

            <section className="book-form-section">
                <h3>Merchandising</h3>

                <label className="book-featured-check">
                    <input
                        type="checkbox"
                        checked={form.isFeatured}
                        disabled={busy}
                        onChange={(event) => change(
                            'isFeatured',
                            event.target.checked,
                        )}
                    />
                    Mark as featured
                </label>
            </section>

            <div className="book-form-actions">
                <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={onCancel}
                >
                    Cancel
                </Button>

                <Button type="submit" loading={busy} disabled={busy}>
                    {editing ? 'Save changes' : 'Create draft book'}
                </Button>
            </div>
        </form>
    )
}