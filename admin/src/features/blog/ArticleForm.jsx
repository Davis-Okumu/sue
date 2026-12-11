import { useState } from 'react'
import Button from '../../components/common/Button.jsx'
import ArticlePreview from './ArticlePreview.jsx'
import { articlePayload } from './blog.validation.js'
import { blogApi } from './blog.api.js'
import { useBlogMutation } from './useBlog.js'
import { estimateReadingTime } from './blog.utils.js'
import './ArticleForm.css'

function initial(article) {
    return {
        title: article?.title ?? '',
        slug: article?.slug ?? '',
        author: article?.author ?? '',
        categoryId: article?.categoryId ?? '',
        excerpt: article?.excerpt ?? '',
        content: article?.content ?? '',
        imageUrl: article?.imageUrl ?? '',
        tags: (article?.tags ?? []).join('\n'),
        readingTimeMinutes: article?.readingTimeMinutes ?? '',
    }
}

export default function ArticleForm({
    article = null,
    categories,
    onClose,
    onSaved,
}) {
    const [form, setForm] = useState(() => initial(article))
    const [validation, setValidation] = useState('')
    const [preview, setPreview] = useState(false)

    const mutation = useBlogMutation(onSaved)

    const disabled = mutation.busy || mutation.uncertain

    const change = (key, value) => {
        setForm((previous) => ({ ...previous, [key]: value }))
        setValidation('')
    }

    const submit = async (event) => {
        event.preventDefault()

        try {
            const body = articlePayload(form, article)

            if (article?.status === 'published') {
                const selected = categories.find(
                    (category) => category.id === form.categoryId,
                )

                if (form.categoryId && selected?.isActive !== true) {
                    throw new Error('Published articles require an active category.')
                }
            }

            await mutation.run(() =>
                article
                    ? blogApi.update(article.id, body)
                    : blogApi.create(body),
            )
        } catch (error) {
            setValidation(error.message)
        }
    }

    return (
        <section className="blog-panel">
            <div className="blog-panel-heading">
                <div>
                    <h2>{article ? 'Edit article' : 'Create article'}</h2>
                    <p>
                        {article
                            ? 'Update article information and content.'
                            : 'New articles are saved as drafts.'}
                    </p>
                </div>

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
                    The save outcome is uncertain. Close this form and
                    refresh the article directory before attempting another save.
                </p>
            )}

            <form onSubmit={submit} className="blog-article-form">
                <fieldset disabled={disabled}>
                    <div className="blog-form-grid">
                        <label>
                            Article title *
                            <input
                                required
                                maxLength={255}
                                value={form.title}
                                onChange={(event) => change('title', event.target.value)}
                            />
                        </label>

                        <label>
                            Author *
                            <input
                                required
                                maxLength={255}
                                value={form.author}
                                onChange={(event) => change('author', event.target.value)}
                            />
                        </label>

                        <label>
                            URL slug
                            <input
                                required={Boolean(article)}
                                maxLength={180}
                                value={form.slug}
                                onChange={(event) => change('slug', event.target.value)}
                                placeholder="Generated automatically when blank"
                            />
                        </label>

                        <label>
                            Category
                            <select
                                value={form.categoryId}
                                onChange={(event) => change('categoryId', event.target.value)}
                            >
                                <option value="">No category</option>
                                {categories.map((category) => (
                                    <option
                                        key={category.id}
                                        value={category.id}
                                        disabled={
                                            article?.status === 'published' &&
                                            !category.isActive
                                        }
                                    >
                                        {category.name}
                                        {!category.isActive ? ' (inactive)' : ''}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <label className="blog-full-width">
                            Image URL
                            <input
                                maxLength={1000}
                                value={form.imageUrl}
                                onChange={(event) => change('imageUrl', event.target.value)}
                                placeholder="https://example.com/image.jpg"
                            />
                        </label>

                        <label className="blog-full-width">
                            Excerpt
                            <textarea
                                rows={4}
                                maxLength={5000}
                                value={form.excerpt}
                                onChange={(event) => change('excerpt', event.target.value)}
                            />
                            <small>{form.excerpt.length}/5000 characters</small>
                        </label>

                        <label className="blog-full-width">
                            Article content
                            <textarea
                                className="blog-content-editor"
                                rows={18}
                                maxLength={200000}
                                value={form.content}
                                onChange={(event) => change('content', event.target.value)}
                            />
                            <small>
                                Plain text only. {form.content.length}/200000 characters.
                            </small>
                        </label>

                        <label>
                            Tags (one per line)
                            <textarea
                                rows={5}
                                value={form.tags}
                                onChange={(event) => change('tags', event.target.value)}
                            />
                            <small>Maximum 30 tags.</small>
                        </label>

                        <label>
                            Reading time in minutes
                            <input
                                type="number"
                                min={1}
                                max={1440}
                                step={1}
                                value={form.readingTimeMinutes}
                                onChange={(event) => change('readingTimeMinutes', event.target.value)}
                                placeholder="Automatic"
                            />
                            <small>
                                Estimated: {estimateReadingTime(form.content)} minutes
                            </small>
                        </label>
                    </div>
                </fieldset>

                <div className="blog-actions">
                    <Button
                        variant="secondary"
                        onClick={() => setPreview((value) => !value)}
                    >
                        {preview ? 'Hide preview' : 'Preview article'}
                    </Button>

                    <Button
                        type="submit"
                        loading={mutation.busy}
                        disabled={disabled}
                    >
                        {article ? 'Save changes' : 'Create draft'}
                    </Button>
                </div>
            </form>

            {preview && <ArticlePreview article={form} />}
        </section>
    )
}