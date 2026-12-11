import { useState } from 'react'
import Button from '../../components/common/Button.jsx'
import { blogCategoriesApi } from './blog.api.js'
import { categoryPayload } from './blog.validation.js'
import { useBlogMutation } from './useBlog.js'
import './BlogCategoryForm.css'

export default function BlogCategoryForm({
    category = null,
    onClose,
    onSaved,
}) {
    const [form, setForm] = useState({
        name: category?.name ?? '',
        slug: category?.slug ?? '',
        description: category?.description ?? '',
        isActive: category?.isActive ?? true,
    })

    const [validation, setValidation] = useState('')
    const mutation = useBlogMutation(onSaved)

    const change = (key, value) => {
        setForm((previous) => ({ ...previous, [key]: value }))
        setValidation('')
    }

    return (
        <section className="blog-panel">
            <div className="blog-panel-heading">
                <h2>{category ? 'Edit blog category' : 'Create blog category'}</h2>

                <Button
                    variant="secondary"
                    disabled={mutation.busy}
                    onClick={onClose}
                >
                    Close
                </Button>
            </div>

            {(validation || mutation.error) && (
                <div role="alert" className="blog-error">
                    {validation || mutation.error}
                </div>
            )}

            {mutation.uncertain && (
                <p className="blog-notice">
                    Save outcome uncertain. Close and refresh the category
                    directory before trying again.
                </p>
            )}

            <form
                className="blog-category-form"
                onSubmit={async (event) => {
                    event.preventDefault()

                    try {
                        const body = categoryPayload(form, category)

                        await mutation.run(() =>
                            category
                                ? blogCategoriesApi.update(category.id, body)
                                : blogCategoriesApi.create(body),
                        )
                    } catch (error) {
                        setValidation(error.message)
                    }
                }}
            >
                <fieldset disabled={mutation.busy || mutation.uncertain}>
                    <div className="blog-form-grid">
                        <label>
                            Category name *
                            <input
                                required
                                maxLength={150}
                                value={form.name}
                                onChange={(event) => change('name', event.target.value)}
                            />
                        </label>

                        <label>
                            Slug
                            <input
                                required={Boolean(category)}
                                maxLength={180}
                                value={form.slug}
                                onChange={(event) => change('slug', event.target.value)}
                                placeholder="Automatically generated"
                            />
                        </label>

                        <label className="blog-full-width">
                            Description
                            <textarea
                                rows={6}
                                maxLength={10000}
                                value={form.description}
                                onChange={(event) => change('description', event.target.value)}
                            />
                        </label>

                        {!category && (
                            <label className="blog-checkbox">
                                <input
                                    type="checkbox"
                                    checked={form.isActive}
                                    onChange={(event) => change('isActive', event.target.checked)}
                                />
                                Activate category immediately
                            </label>
                        )}
                    </div>
                </fieldset>

                <div className="blog-actions">
                    <Button
                        type="submit"
                        loading={mutation.busy}
                        disabled={mutation.busy || mutation.uncertain}
                    >
                        {category ? 'Save changes' : 'Create category'}
                    </Button>
                </div>
            </form>
        </section>
    )
}