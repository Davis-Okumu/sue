import { useCallback, useState } from 'react'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'
import ArticlePreview from './ArticlePreview.jsx'
import ArticleForm from './ArticleForm.jsx'
import { blogApi } from './blog.api.js'
import { useBlogResource, useBlogMutation } from './useBlog.js'
import { publicationPayload } from './blog.validation.js'
import {
    articleStatus,
    formatDate,
    errorMessage,
} from './blog.utils.js'
import './ArticleDetails.css'

export default function ArticleDetails({
    id,
    categories,
    onClose,
    onChanged,
}) {
    const [editing, setEditing] = useState(false)
    const [action, setAction] = useState(null)
    const [schedule, setSchedule] = useState('')
    const [validation, setValidation] = useState('')

    const loader = useCallback(
        (signal) => blogApi.get(id, signal),
        [id],
    )

    const resource = useBlogResource(loader)

    const changed = () => {
        setAction(null)
        setEditing(false)
        resource.refresh()
        onChanged()
    }

    const mutation = useBlogMutation(changed)

    if (resource.loading) {
        return <FeedbackState type="loading" title="Loading article" />
    }

    if (resource.error) {
        return (
            <section className="blog-panel">
                <Button variant="secondary" onClick={onClose}>
                    Back to articles
                </Button>

                <FeedbackState
                    type="error"
                    title="Article unavailable"
                    description={errorMessage(resource.error)}
                    onRetry={resource.refresh}
                />
            </section>
        )
    }

    const article = resource.data

    if (!article) return null

    if (editing) {
        return (
            <ArticleForm
                article={article}
                categories={categories}
                onClose={() => {
                    setEditing(false)
                    resource.refresh()
                    onChanged()
                }}
                onSaved={changed}
            />
        )
    }

    const publishable = Boolean(
        article.title?.trim() &&
        article.author?.trim() &&
        article.content?.trim() &&
        !/[<>]/.test(article.content) &&
        (
            article.categoryId === null ||
            article.category?.isActive === true
        ),
    )

    const canPublish = publishable && article.status !== 'archived'
    const disabled = mutation.busy || mutation.uncertain

    const requestStatus = (status, scheduled = false) => {
        try {
            const body = scheduled
                ? publicationPayload(status, schedule)
                : status === 'published'
                    ? { status, publishedAt: new Date().toISOString() }
                    : publicationPayload(status)

            setValidation('')
            setAction({
                label: scheduled
                    ? 'Schedule publication'
                    : status === 'published'
                        ? 'Publish now'
                        : status === 'archived'
                            ? 'Archive article'
                            : 'Restore to draft',
                description: status === 'published'
                    ? 'The article publication date and visibility will be updated.'
                    : 'The article will be hidden and its featured status cleared.',
                danger: status === 'archived',
                operation: () => blogApi.status(id, body),
            })
        } catch (error) {
            setValidation(error.message)
        }
    }

    return (
        <section className="blog-panel">
            <div className="blog-panel-heading">
                <div>
                    <h2>{article.title}</h2>
                    <StatusBadge
                        status={article.status}
                        label={articleStatus(article)}
                    />
                </div>

                <Button
                    variant="secondary"
                    disabled={mutation.busy}
                    onClick={onClose}
                >
                    Back to articles
                </Button>
            </div>

            {(validation || mutation.error) && (
                <div role="alert" className="blog-error">
                    {validation || mutation.error}
                </div>
            )}

            {mutation.uncertain && (
                <p className="blog-notice">
                    The operation outcome is uncertain. Return to the directory
                    and reload the article before making further changes.
                </p>
            )}

            <dl className="blog-detail-grid">
                <div><dt>Article ID</dt><dd>{article.id}</dd></div>
                <div><dt>Slug</dt><dd>{article.slug}</dd></div>
                <div><dt>Author</dt><dd>{article.author}</dd></div>
                <div><dt>Category</dt><dd>{article.category?.name || 'Uncategorized'}</dd></div>
                <div><dt>Featured</dt><dd>{article.isFeatured ? 'Yes' : 'No'}</dd></div>
                <div><dt>Public visibility</dt><dd>{article.isPubliclyVisible ? 'Visible' : 'Hidden'}</dd></div>
                <div><dt>Publication (EAT)</dt><dd>{formatDate(article.publishedAt)}</dd></div>
                <div><dt>Created (EAT)</dt><dd>{formatDate(article.createdAt)}</dd></div>
                <div><dt>Updated (EAT)</dt><dd>{formatDate(article.updatedAt)}</dd></div>
                <div><dt>Reading time</dt><dd>{article.readingTimeMinutes ?? 'Not set'} min</dd></div>
            </dl>

            <div className="blog-actions">
                <Button
                    variant="secondary"
                    disabled={disabled || article.status === 'archived'}
                    onClick={() => setEditing(true)}
                >
                    Edit article
                </Button>

                <Button
                    disabled={disabled || !canPublish}
                    onClick={() => requestStatus('published')}
                >
                    Publish now
                </Button>

                <Button
                    variant="secondary"
                    disabled={disabled || article.status === 'draft'}
                    onClick={() => requestStatus('draft')}
                >
                    Restore to draft
                </Button>

                <Button
                    variant="danger"
                    disabled={disabled || article.status === 'archived'}
                    onClick={() => requestStatus('archived')}
                >
                    Archive
                </Button>

                <Button
                    variant="outline"
                    disabled={
                        disabled ||
                        (
                            !article.isFeatured &&
                            (
                                article.status !== 'published' ||
                                !publishable
                            )
                        )
                    }
                    onClick={() => setAction({
                        label: article.isFeatured ? 'Remove featured status' : 'Feature article',
                        description: 'Update the article featured setting.',
                        operation: () => blogApi.featured(id, !article.isFeatured),
                    })}
                >
                    {article.isFeatured ? 'Unfeature' : 'Feature article'}
                </Button>
            </div>

            {!canPublish && (
                <p className="blog-notice">
                    {article.status === 'archived'
                        ? 'Restore this article to draft before editing or publishing.'
                        : 'Publication requires a title, author, plain-text content and an active category if assigned.'}
                </p>
            )}

            <div className="blog-schedule">
                <label>
                    Schedule publication (East Africa Time)
                    <input
                        type="datetime-local"
                        value={schedule}
                        disabled={disabled || !canPublish}
                        onChange={(event) => setSchedule(event.target.value)}
                    />
                </label>

                <Button
                    disabled={disabled || !canPublish || !schedule}
                    onClick={() => requestStatus('published', true)}
                >
                    Schedule
                </Button>
            </div>

            <ArticlePreview article={article} />

            <ConfirmDialog
                open={Boolean(action)}
                title={action?.label || 'Confirm change'}
                description={action?.description || ''}
                confirmLabel={action?.label || 'Confirm'}
                danger={Boolean(action?.danger)}
                busy={mutation.busy}
                onClose={() => setAction(null)}
                onConfirm={async () => {
                    if (!action) return

                    const success = await mutation.run(action.operation)

                    if (!success) {
                        throw new Error('Change not confirmed. Review the operation result.')
                    }
                }}
            />
        </section>
    )
}