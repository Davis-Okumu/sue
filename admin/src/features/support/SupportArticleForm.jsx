import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    useSupportRecord,
    useSupportResourceActions,
    useSupportCategoryOptions,
} from './useSupport.js'

import {
    createArticleForm,
    validateArticleForm,
} from './support.validation.js'

import {
    ARTICLE_STATUSES,
    createSupportSlug,
    formatSupportDate,
    formatSupportCount,
    getSupportStatusLabel,
} from './support.utils.js'

import './SupportArticleForm.css'

/* =========================================================
   FORM FIELD
========================================================= */

function FormField({
    label,
    error,
    hint,
    children,
}) {
    return (
        <label className="support-article-form-field">
            <span>{label}</span>

            {children}

            {hint && (
                <small className="support-article-form-hint">
                    {hint}
                </small>
            )}

            {error && (
                <small
                    className="support-article-form-field-error"
                    role="alert"
                >
                    {error}
                </small>
            )}
        </label>
    )
}

/* =========================================================
   ARTICLE CONTENT PREVIEW
========================================================= */

function ArticlePreview({ form, category }) {
    const paragraphs = String(form.paragraphs ?? '')
        .split(/\r?\n/)
        .map((value) => value.trim())
        .filter(Boolean)

    return (
        <article className="support-article-form-preview">
            <span className="support-article-form-eyebrow">
                Content preview
            </span>

            <small>
                {category?.title || 'No category selected'}
            </small>

            <h3>{form.title || 'Article title'}</h3>

            {form.question && (
                <h4>{form.question}</h4>
            )}

            {form.excerpt && (
                <p>{form.excerpt}</p>
            )}

            {form.answer && (
                <p>{form.answer}</p>
            )}

            {paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
            ))}

            {!form.answer && paragraphs.length === 0 && (
                <p>No article content has been added.</p>
            )}

            {form.actionLabel && (
                <div className="support-article-form-preview-action">
                    <strong>{form.actionLabel}</strong>

                    <small>
                        {form.actionHref || 'No destination'}
                    </small>
                </div>
            )}

            <small>
                Administrative preview only. Links are not
                activated and public visibility is not guaranteed.
            </small>
        </article>
    )
}

/* =========================================================
   ARTICLE EDITOR
========================================================= */

function ArticleEditor({
    record,
    mode,
    readOnly,
    busy,
    mutationError,
    categoryLookup,
    onSave,
    onClose,
}) {
    const [form, setForm] = useState(
        () => createArticleForm(record),
    )

    const [errors, setErrors] = useState({})
    const [showPreview, setShowPreview] = useState(false)

    const [automaticSlug, setAutomaticSlug] = useState(
        mode === 'create',
    )

    const selectedCategory =
        categoryLookup.categories.find(
            (category) =>
                String(category.id) === String(form.categoryId),
        )

    const disabled = readOnly || busy

    const categoriesUnavailable =
        categoryLookup.loading ||
        Boolean(categoryLookup.error)

    function updateField(name, value) {
        setForm((previous) => {
            const next = {
                ...previous,
                [name]: value,
            }

            if (name === 'title' && automaticSlug) {
                next.slug = createSupportSlug(value)
            }

            if (
                name === 'status' &&
                value !== 'published'
            ) {
                next.isFeatured = false
                next.isPopular = false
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

            ...(name === 'status'
                ? {
                    isFeatured: undefined,
                    isPopular: undefined,
                }
                : {}),
        }))
    }

    function regenerateSlug() {
        setAutomaticSlug(true)

        updateField(
            'slug',
            createSupportSlug(form.title),
        )
    }

    function textInput(name, placeholder = '', type = 'text') {
        return (
            <input
                type={type}
                value={form[name] ?? ''}
                placeholder={placeholder}
                disabled={disabled}
                aria-invalid={Boolean(errors[name])}
                onChange={(event) =>
                    updateField(name, event.target.value)
                }
            />
        )
    }

    function textArea(name, rows, placeholder = '') {
        return (
            <textarea
                rows={rows}
                value={form[name] ?? ''}
                placeholder={placeholder}
                disabled={disabled}
                aria-invalid={Boolean(errors[name])}
                onChange={(event) =>
                    updateField(name, event.target.value)
                }
            />
        )
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            readOnly ||
            busy ||
            categoriesUnavailable
        ) {
            return
        }

        if (!selectedCategory) {
            setErrors({
                categoryId: 'Select an available support category.',
            })

            return
        }

        const options = {
            category: selectedCategory,
        }

        const result = validateArticleForm(
            form,
            options,
        )

        setErrors(result.errors)

        if (!result.valid) return

        try {
            await onSave(form, options)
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
            className="support-article-form-editor"
            onSubmit={handleSubmit}
        >
            <div className="support-article-form-body">
                <section className="support-article-form-section">
                    <h3>Article information</h3>

                    <p>
                        Define the article identity and its
                        associated knowledge base category.
                    </p>

                    <FormField
                        label="Support category"
                        error={errors.categoryId}
                    >
                        <select
                            value={form.categoryId ?? ''}
                            disabled={
                                disabled ||
                                categoriesUnavailable
                            }
                            aria-invalid={Boolean(errors.categoryId)}
                            onChange={(event) =>
                                updateField(
                                    'categoryId',
                                    event.target.value,
                                )
                            }
                        >
                            <option value="">
                                Select support category
                            </option>

                            {form.categoryId &&
                                !selectedCategory && (
                                    <option value={form.categoryId}>
                                        Category #{form.categoryId}
                                        {' (Unavailable)'}
                                    </option>
                                )}

                            {categoryLookup.categories.map(
                                (category) => (
                                    <option
                                        key={category.id}
                                        value={category.id}
                                    >
                                        {category.title}
                                        {!category.isActive
                                            ? ' (Inactive)'
                                            : ''}
                                    </option>
                                ),
                            )}
                        </select>
                    </FormField>

                    {categoryLookup.loading && (
                        <p role="status">
                            Loading support categories...
                        </p>
                    )}

                    {categoryLookup.error && (
                        <div
                            className="support-article-form-error"
                            role="alert"
                        >
                            <p>{categoryLookup.errorMessage}</p>

                            <button
                                type="button"
                                disabled={busy}
                                onClick={categoryLookup.reload}
                            >
                                Retry categories
                            </button>
                        </div>
                    )}

                    {selectedCategory?.isActive === false && (
                        <div className="support-article-form-warning">
                            This category is inactive. Articles
                            cannot be published under an inactive
                            category.
                        </div>
                    )}

                    <FormField
                        label="Article title"
                        error={errors.title}
                    >
                        {textInput(
                            'title',
                            'e.g. How to track your order',
                        )}
                    </FormField>

                    <FormField
                        label="Slug"
                        error={errors.slug}
                    >
                        <input
                            type="text"
                            value={form.slug ?? ''}
                            disabled={disabled}
                            placeholder="how-to-track-your-order"
                            aria-invalid={Boolean(errors.slug)}
                            onChange={(event) => {
                                setAutomaticSlug(false)

                                updateField(
                                    'slug',
                                    event.target.value,
                                )
                            }}
                        />
                    </FormField>

                    {!readOnly && (
                        <div className="support-article-form-slug">
                            <small>
                                Changing an existing slug may
                                affect customer-facing links.
                            </small>

                            <button
                                type="button"
                                disabled={
                                    busy ||
                                    !String(form.title ?? '').trim()
                                }
                                onClick={regenerateSlug}
                            >
                                Generate slug
                            </button>
                        </div>
                    )}
                </section>

                <section className="support-article-form-section">
                    <h3>Article content</h3>

                    <p>
                        Write clear, helpful answers to
                        customer support questions.
                    </p>

                    <FormField
                        label="Question"
                        error={errors.question}
                    >
                        {textInput(
                            'question',
                            'What question does this article answer?',
                        )}
                    </FormField>

                    <FormField
                        label="Excerpt"
                        error={errors.excerpt}
                        hint="A short summary for knowledge base listings."
                    >
                        {textArea(
                            'excerpt',
                            3,
                            'Brief article summary',
                        )}
                    </FormField>

                    <FormField
                        label="Answer"
                        error={errors.answer}
                    >
                        {textArea(
                            'answer',
                            8,
                            'Write the main answer here',
                        )}
                    </FormField>

                    <FormField
                        label="Additional paragraphs"
                        error={errors.paragraphs}
                        hint="Enter each additional paragraph on a separate line."
                    >
                        {textArea(
                            'paragraphs',
                            7,
                            'Additional supporting information',
                        )}
                    </FormField>

                    <small className="support-article-form-hint">
                        Published articles require an answer
                        or at least one valid paragraph.
                        Content is rendered as text.
                    </small>

                    <button
                        type="button"
                        onClick={() =>
                            setShowPreview((previous) => !previous)
                        }
                        aria-expanded={showPreview}
                    >
                        {showPreview
                            ? 'Hide content preview'
                            : 'Preview article'}
                    </button>

                    {showPreview && (
                        <ArticlePreview
                            form={form}
                            category={selectedCategory}
                        />
                    )}
                </section>

                <section className="support-article-form-section">
                    <h3>Search and discovery</h3>

                    <p>
                        Improve article organization and
                        knowledge base search.
                    </p>

                    <div className="support-article-form-grid">
                        <FormField
                            label="Keywords"
                            error={errors.keywords}
                            hint="One keyword per line."
                        >
                            {textArea(
                                'keywords',
                                5,
                                'orders\ntracking\ndelivery',
                            )}
                        </FormField>

                        <FormField
                            label="Tags"
                            error={errors.tags}
                            hint="One tag per line."
                        >
                            {textArea(
                                'tags',
                                5,
                                'shipping\ncustomer-support',
                            )}
                        </FormField>
                    </div>
                </section>

                <section className="support-article-form-section">
                    <h3>Call to action</h3>

                    <p>
                        Optionally direct customers to another
                        relevant resource.
                    </p>

                    <FormField
                        label="Action label"
                        error={errors.actionLabel}
                    >
                        {textInput(
                            'actionLabel',
                            'e.g. Contact support',
                        )}
                    </FormField>

                    <FormField
                        label="Action destination"
                        error={errors.actionHref}
                        hint="Use an approved site-relative path or HTTPS destination."
                    >
                        {textInput(
                            'actionHref',
                            '/support/contact',
                        )}
                    </FormField>

                    {errors.action && (
                        <small
                            className="support-article-form-field-error"
                            role="alert"
                        >
                            {errors.action}
                        </small>
                    )}

                    {!readOnly && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                updateField('actionLabel', '')
                                updateField('actionHref', '')
                            }}
                        >
                            Remove call to action
                        </button>
                    )}
                </section>

                <section className="support-article-form-section">
                    <h3>Publication and visibility</h3>

                    <FormField
                        label="Publication status"
                        error={errors.status}
                    >
                        <select
                            value={form.status}
                            disabled={disabled}
                            aria-invalid={Boolean(errors.status)}
                            onChange={(event) =>
                                updateField(
                                    'status',
                                    event.target.value,
                                )
                            }
                        >
                            {ARTICLE_STATUSES.map((status) => (
                                <option
                                    key={status}
                                    value={status}
                                    disabled={
                                        status === 'published' &&
                                        selectedCategory?.isActive !== true &&
                                        form.status !== 'published'
                                    }
                                >
                                    {getSupportStatusLabel(status)}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <div className="support-article-form-warning">
                        {form.status === 'published'
                            ? 'Saving a published article may make its content available to customers, subject to server publication rules.'
                            : form.status === 'archived'
                                ? 'Archived articles are not publicly available.'
                                : 'Draft articles are not publicly available.'}
                    </div>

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
                            disabled={disabled}
                            aria-invalid={Boolean(errors.sortOrder)}
                            onChange={(event) =>
                                updateField(
                                    'sortOrder',
                                    event.target.value,
                                )
                            }
                        />
                    </FormField>

                    <label className="support-article-form-checkbox">
                        <input
                            type="checkbox"
                            checked={form.isFeatured === true}
                            disabled={
                                disabled ||
                                form.status !== 'published'
                            }
                            onChange={(event) =>
                                updateField(
                                    'isFeatured',
                                    event.target.checked,
                                )
                            }
                        />

                        <span>
                            <strong>Featured article</strong>

                            <small>
                                Highlight this published article
                                in the knowledge base.
                            </small>
                        </span>
                    </label>

                    {errors.isFeatured && (
                        <small
                            className="support-article-form-field-error"
                            role="alert"
                        >
                            {errors.isFeatured}
                        </small>
                    )}

                    <label className="support-article-form-checkbox">
                        <input
                            type="checkbox"
                            checked={form.isPopular === true}
                            disabled={
                                disabled ||
                                form.status !== 'published'
                            }
                            onChange={(event) =>
                                updateField(
                                    'isPopular',
                                    event.target.checked,
                                )
                            }
                        />

                        <span>
                            <strong>Popular article</strong>

                            <small>
                                Include this published article
                                among popular support content.
                            </small>
                        </span>
                    </label>

                    {errors.isPopular && (
                        <small
                            className="support-article-form-field-error"
                            role="alert"
                        >
                            {errors.isPopular}
                        </small>
                    )}

                    {form.status !== 'published' && (
                        <small className="support-article-form-hint">
                            Featured and popular controls
                            require published status.
                        </small>
                    )}
                </section>

                {record && (
                    <section className="support-article-form-section">
                        <h3>Article information and analytics</h3>

                        <dl className="support-article-form-metadata">
                            <div>
                                <dt>Article ID</dt>
                                <dd>{record.id}</dd>
                            </div>

                            <div>
                                <dt>Recorded views</dt>

                                <dd>
                                    {formatSupportCount(
                                        record.viewCount,
                                    )}
                                </dd>
                            </div>

                            <div>
                                <dt>Created</dt>

                                <dd>
                                    {formatSupportDate(
                                        record.createdAt,
                                    )}
                                </dd>
                            </div>

                            <div>
                                <dt>Last updated</dt>

                                <dd>
                                    {formatSupportDate(
                                        record.updatedAt,
                                    )}
                                </dd>
                            </div>

                            <div>
                                <dt>Publication date</dt>

                                <dd>
                                    {formatSupportDate(
                                        record.publishedAt,
                                    )}
                                </dd>
                            </div>

                            <div>
                                <dt>Saved status</dt>

                                <dd>
                                    {getSupportStatusLabel(
                                        record.status,
                                    )}
                                </dd>
                            </div>
                        </dl>
                    </section>
                )}

                {(errors.form || mutationError) && (
                    <div
                        className="support-article-form-error"
                        role="alert"
                    >
                        {errors.form || mutationError}
                    </div>
                )}
            </div>

            <footer className="support-article-form-footer">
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
                        className="support-article-form-primary"
                        disabled={
                            busy ||
                            categoriesUnavailable ||
                            !selectedCategory
                        }
                    >
                        {busy
                            ? 'Saving...'
                            : mode === 'create'
                                ? 'Create article'
                                : 'Save changes'}
                    </button>
                )}
            </footer>
        </form>
    )
}

/* =========================================================
   ARTICLE FORM DIALOG
========================================================= */

export default function SupportArticleForm({
    mode = 'view',
    articleId = null,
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
        'articles',
        articleId,
        !creating && Boolean(articleId),
    )

    const categoryLookup =
        useSupportCategoryOptions(true)

    const {
        busy,
        errorMessage: mutationError,
        create,
        update,
        clearError,
    } = useSupportResourceActions('articles')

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

    function handleClose() {
        if (busyRef.current) return

        onClose?.()
    }

    function handleCancel(event) {
        event.preventDefault()
        handleClose()
    }

    async function handleSave(form, options) {
        if (readOnly || busyRef.current) return

        clearError()

        let result

        if (creating) {
            result = await create(
                form,
                options,
            )
        } else {
            if (
                !record ||
                String(record.id) !== String(articleId)
            ) {
                return
            }

            result = await update(
                record,
                form,
                options,
            )
        }

        onSaved?.(result)
    }

    const validRecord =
        record &&
        String(record.id) === String(articleId)

    const title = creating
        ? 'Create knowledge base article'
        : readOnly
            ? 'Article details'
            : 'Edit knowledge base article'

    return (
        <dialog
            ref={dialogRef}
            className="support-article-form"
            aria-labelledby="support-article-form-title"
            onCancel={handleCancel}
        >
            <div className="support-article-form-layout">
                <header className="support-article-form-header">
                    <div>
                        <span className="support-article-form-eyebrow">
                            Knowledge base
                        </span>

                        <h2 id="support-article-form-title">
                            {title}
                        </h2>

                        <p>
                            Manage article content,
                            discovery and publication.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="support-article-form-close"
                        aria-label="Close article form"
                        disabled={busy}
                        onClick={handleClose}
                    >
                        &times;
                    </button>
                </header>

                {creating && readOnly ? (
                    <div
                        className="support-article-form-feedback"
                        role="alert"
                    >
                        <h3>Permission required</h3>

                        <p>
                            You do not have permission
                            to create articles.
                        </p>

                        <button
                            type="button"
                            onClick={handleClose}
                        >
                            Close
                        </button>
                    </div>
                ) : !creating && loading ? (
                    <div
                        className="support-article-form-feedback"
                        role="status"
                    >
                        Loading article details...
                    </div>
                ) : !creating && error ? (
                    <div
                        className="support-article-form-feedback"
                        role="alert"
                    >
                        <h3>Unable to load article</h3>

                        <p>{errorMessage}</p>

                        <button
                            type="button"
                            onClick={reload}
                        >
                            Try again
                        </button>
                    </div>
                ) : creating || validRecord ? (
                    <ArticleEditor
                        key={
                            creating
                                ? 'new'
                                : String(record.id)
                        }
                        record={creating ? null : record}
                        mode={mode}
                        readOnly={readOnly}
                        busy={busy}
                        mutationError={mutationError}
                        categoryLookup={categoryLookup}
                        onSave={handleSave}
                        onClose={handleClose}
                    />
                ) : (
                    <div className="support-article-form-feedback">
                        <h3>Article unavailable</h3>

                        <button
                            type="button"
                            onClick={reload}
                        >
                            Retry
                        </button>
                    </div>
                )}
            </div>
        </dialog>
    )
}