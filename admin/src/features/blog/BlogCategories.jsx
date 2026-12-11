import { useCallback, useState } from 'react'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'
import BlogFilters from './BlogFilters.jsx'
import BlogCategoryForm from './BlogCategoryForm.jsx'
import { blogCategoriesApi } from './blog.api.js'
import { useBlogResource, useBlogMutation } from './useBlog.js'
import {
    CATEGORY_FILTERS,
    count,
    formatDate,
    errorMessage,
} from './blog.utils.js'
import './BlogCategories.css'

function CategoryDetails({ id, onClose, onChanged }) {
    const [editing, setEditing] = useState(false)
    const [action, setAction] = useState(null)

    const loader = useCallback(
        (signal) => blogCategoriesApi.get(id, signal),
        [id],
    )

    const resource = useBlogResource(loader)

    const changed = (result) => {
        setAction(null)
        setEditing(false)
        onChanged()

        if (result?.deleted) {
            onClose()
        } else {
            resource.refresh()
        }
    }

    const mutation = useBlogMutation(changed)

    if (resource.loading) {
        return <FeedbackState type="loading" title="Loading category" />
    }

    if (resource.error) {
        return (
            <section className="blog-panel">
                <Button variant="secondary" onClick={onClose}>Back</Button>
                <FeedbackState
                    type="error"
                    title="Category unavailable"
                    description={errorMessage(resource.error)}
                    onRetry={resource.refresh}
                />
            </section>
        )
    }

    const category = resource.data

    if (!category) return null

    if (editing) {
        return (
            <BlogCategoryForm
                category={category}
                onSaved={changed}
                onClose={() => {
                    setEditing(false)
                    resource.refresh()
                    onChanged()
                }}
            />
        )
    }

    const disabled = mutation.busy || mutation.uncertain

    return (
        <section className="blog-panel">
            <div className="blog-panel-heading">
                <div>
                    <h2>{category.name}</h2>
                    <StatusBadge status={category.isActive ? 'active' : 'inactive'} />
                </div>

                <Button
                    variant="secondary"
                    disabled={mutation.busy}
                    onClick={onClose}
                >
                    Back to categories
                </Button>
            </div>

            {mutation.error && (
                <div role="alert" className="blog-error">{mutation.error}</div>
            )}

            {mutation.uncertain && (
                <p className="blog-notice">
                    Outcome uncertain. Return to the directory and refresh.
                </p>
            )}

            <dl className="blog-detail-grid">
                <div><dt>ID</dt><dd>{category.id}</dd></div>
                <div><dt>Slug</dt><dd>{category.slug}</dd></div>
                <div><dt>Articles</dt><dd>{count(category.articleCount)}</dd></div>
                <div><dt>Published articles</dt><dd>{count(category.publishedArticleCount)}</dd></div>
                <div><dt>Visible articles</dt><dd>{count(category.visibleArticleCount)}</dd></div>
                <div><dt>Created (EAT)</dt><dd>{formatDate(category.createdAt)}</dd></div>
            </dl>

            <p className="blog-category-description">
                {category.description || 'No description provided.'}
            </p>

            <div className="blog-actions">
                <Button
                    variant="secondary"
                    disabled={disabled}
                    onClick={() => setEditing(true)}
                >
                    Edit category
                </Button>

                <Button
                    variant={category.isActive ? 'outline' : 'primary'}
                    disabled={disabled}
                    onClick={() => setAction({
                        label: category.isActive ? 'Deactivate category' : 'Activate category',
                        description: category.isActive
                            ? 'Associated articles will be hidden from the public website.'
                            : 'Eligible published articles may become publicly visible.',
                        operation: () => blogCategoriesApi.status(id, !category.isActive),
                    })}
                >
                    {category.isActive ? 'Deactivate' : 'Activate'}
                </Button>

                <Button
                    variant="danger"
                    disabled={disabled || category.articleCount !== 0}
                    onClick={() => setAction({
                        label: 'Delete category',
                        description: 'Permanently delete this unreferenced category.',
                        danger: true,
                        operation: () => blogCategoriesApi.remove(id),
                    })}
                >
                    Delete category
                </Button>
            </div>

            {category.articleCount !== 0 && (
                <p className="blog-notice">
                    Reassign all associated articles before deleting this category.
                </p>
            )}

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
                        throw new Error('Category change not confirmed.')
                    }
                }}
            />
        </section>
    )
}

export default function BlogCategories({ onChanged }) {
    const [filters, setFilters] = useState({ ...CATEGORY_FILTERS })
    const [selected, setSelected] = useState(null)
    const [creating, setCreating] = useState(false)

    const loader = useCallback(
        (signal) => blogCategoriesApi.list(filters, signal),
        [filters],
    )

    const resource = useBlogResource(loader)

    const refresh = () => {
        resource.refresh()
        onChanged()
    }

    if (creating) {
        return (
            <BlogCategoryForm
                onClose={() => {
                    setCreating(false)
                    refresh()
                }}
                onSaved={() => {
                    setCreating(false)
                    setFilters((value) => ({ ...value, page: 1 }))
                    refresh()
                }}
            />
        )
    }

    if (selected) {
        return (
            <CategoryDetails
                key={selected}
                id={selected}
                onChanged={refresh}
                onClose={() => {
                    setSelected(null)
                    refresh()
                }}
            />
        )
    }

    const columns = [
        { key: 'name', label: 'Category' },
        { key: 'slug', label: 'Slug' },
        {
            key: 'isActive',
            label: 'Status',
            render: (row) => (
                <StatusBadge status={row.isActive ? 'active' : 'inactive'} />
            ),
        },
        { key: 'articleCount', label: 'Articles', align: 'right' },
        { key: 'publishedArticleCount', label: 'Published', align: 'right' },
        { key: 'visibleArticleCount', label: 'Visible', align: 'right' },
        {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
                <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelected(row.id)}
                >
                    Manage
                </Button>
            ),
        },
    ]

    return (
        <section className="blog-category-directory">
            <div className="blog-panel-heading">
                <div>
                    <h2>Blog categories</h2>
                    <p>Organize articles and control category visibility.</p>
                </div>

                <Button onClick={() => setCreating(true)}>
                    Add category
                </Button>
            </div>

            <BlogFilters
                mode="categories"
                value={filters}
                onChange={setFilters}
            />

            <DataTable
                columns={columns}
                rows={resource.data?.items ?? []}
                loading={resource.loading}
                error={resource.error}
                onRetry={resource.refresh}
                emptyTitle="No blog categories found"
                emptyDescription="Create a category or change the filters."
            />

            {resource.data && (
                <>
                    {filters.page > Math.max(1, resource.data.pagination.totalPages) && (
                        <Button
                            variant="secondary"
                            onClick={() => setFilters((value) => ({ ...value, page: 1 }))}
                        >
                            Return to first page
                        </Button>
                    )}

                    <Pagination
                        page={filters.page}
                        pageSize={filters.limit}
                        totalItems={resource.data.pagination.total}
                        onPageChange={(page) => setFilters((value) => ({ ...value, page }))}
                        onPageSizeChange={(limit) => setFilters((value) => ({
                            ...value,
                            limit,
                            page: 1,
                        }))}
                    />
                </>
            )}
        </section>
    )
}