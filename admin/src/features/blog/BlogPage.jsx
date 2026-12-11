import { useCallback, useState } from 'react'
import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import BlogOverview from './BlogOverview.jsx'
import BlogFilters from './BlogFilters.jsx'
import BlogCategories from './BlogCategories.jsx'
import ArticleForm from './ArticleForm.jsx'
import ArticleDetails from './ArticleDetails.jsx'
import { blogApi } from './blog.api.js'
import {
    useBlogResource,
    useBlogCategories,
} from './useBlog.js'
import {
    ARTICLE_FILTERS,
    articleStatus,
    formatDate,
    errorMessage,
} from './blog.utils.js'
import './BlogPage.css'

export default function BlogPage() {
    const [tab, setTab] = useState('articles')
    const [filters, setFilters] = useState({ ...ARTICLE_FILTERS })
    const [selected, setSelected] = useState(null)
    const [creating, setCreating] = useState(false)

    const overviewLoader = useCallback(
        (signal) => blogApi.overview(signal),
        [],
    )

    const listLoader = useCallback(
        (signal) => blogApi.list(filters, signal),
        [filters],
    )

    const overview = useBlogResource(overviewLoader)
    const articles = useBlogResource(listLoader, tab === 'articles')
    const categories = useBlogCategories()

    const refresh = () => {
        overview.refresh()
        articles.refresh()
        categories.refresh()
    }

    const columns = [
        {
            key: 'title',
            label: 'Article',
            render: (row) => (
                <div className="blog-table-title">
                    <strong>{row.title}</strong>
                    <small>{row.slug}</small>
                </div>
            ),
        },
        { key: 'author', label: 'Author' },
        {
            key: 'category',
            label: 'Category',
            render: (row) => row.category?.name || 'Uncategorized',
        },
        {
            key: 'status',
            label: 'Status',
            render: (row) => (
                <StatusBadge
                    status={row.status}
                    label={articleStatus(row)}
                />
            ),
        },
        {
            key: 'isFeatured',
            label: 'Featured',
            render: (row) => row.isFeatured ? 'Yes' : 'No',
        },
        {
            key: 'publishedAt',
            label: 'Publication (EAT)',
            render: (row) => formatDate(row.publishedAt),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelected(row.id)}
                >
                    Manage
                </Button>
            ),
        },
    ]

    return (
        <div className="blog-page">
            <PageHeader
                eyebrow="Content management"
                title="Blog"
                description="Manage educational articles, publication schedules and blog categories."
                actions={
                    !creating && !selected && (
                        <Button variant="secondary" onClick={refresh}>
                            Refresh
                        </Button>
                    )
                }
            />

            <BlogOverview resource={overview} />

            {!creating && !selected && (
                <nav className="blog-tabs" aria-label="Blog management sections">
                    <button
                        type="button"
                        aria-pressed={tab === 'articles'}
                        className={tab === 'articles' ? 'is-active' : ''}
                        onClick={() => setTab('articles')}
                    >
                        Articles
                    </button>

                    <button
                        type="button"
                        aria-pressed={tab === 'categories'}
                        className={tab === 'categories' ? 'is-active' : ''}
                        onClick={() => setTab('categories')}
                    >
                        Blog categories
                    </button>
                </nav>
            )}

            {tab === 'categories' ? (
                <BlogCategories onChanged={refresh} />
            ) : (
                <>
                    {categories.error && (
                        <FeedbackState
                            type="error"
                            title="Category selector unavailable"
                            description={errorMessage(categories.error)}
                            onRetry={categories.refresh}
                            compact
                        />
                    )}

                    {creating ? (
                        categories.data ? (
                            <ArticleForm
                                categories={categories.data}
                                onClose={() => {
                                    setCreating(false)
                                    refresh()
                                }}
                                onSaved={(article) => {
                                    setCreating(false)
                                    setSelected(article.id)
                                    refresh()
                                }}
                            />
                        ) : (
                            <section className="blog-panel">
                                <Button
                                    variant="secondary"
                                    onClick={() => setCreating(false)}
                                >
                                    Back to articles
                                </Button>
                                <p>Category information is required before creating an article.</p>
                            </section>
                        )
                    ) : selected ? (
                        categories.data ? (
                            <ArticleDetails
                                key={selected}
                                id={selected}
                                categories={categories.data}
                                onChanged={refresh}
                                onClose={() => {
                                    setSelected(null)
                                    refresh()
                                }}
                            />
                        ) : (
                            <section className="blog-panel">
                                <Button
                                    variant="secondary"
                                    onClick={() => setSelected(null)}
                                >
                                    Back to articles
                                </Button>
                                <p>Loading category information for article management.</p>
                            </section>
                        )
                    ) : (
                        <section className="blog-directory">
                            <div className="blog-panel-heading">
                                <div>
                                    <h2>Articles</h2>
                                    <p>Review and manage all blog content.</p>
                                </div>

                                <Button
                                    disabled={!categories.data}
                                    onClick={() => setCreating(true)}
                                >
                                    Create article
                                </Button>
                            </div>

                            <BlogFilters
                                value={filters}
                                onChange={setFilters}
                                categories={categories.data ?? []}
                            />

                            <DataTable
                                columns={columns}
                                rows={articles.data?.items ?? []}
                                loading={articles.loading}
                                error={articles.error}
                                onRetry={articles.refresh}
                                emptyTitle="No articles found"
                                emptyDescription="Create an article or adjust your filters."
                            />

                            {articles.data && (
                                <>
                                    {filters.page > Math.max(1, articles.data.pagination.totalPages) && (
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
                                        totalItems={articles.data.pagination.total}
                                        onPageChange={(page) => setFilters((value) => ({
                                            ...value,
                                            page,
                                        }))}
                                        onPageSizeChange={(limit) => setFilters((value) => ({
                                            ...value,
                                            limit,
                                            page: 1,
                                        }))}
                                    />
                                </>
                            )}
                        </section>
                    )}
                </>
            )}
        </div>
    )
}