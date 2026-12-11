import { useEffect, useState } from 'react'

import {
    useSupportFilters,
    useSupportList,
    useSupportResourceActions,
    useSupportCategoryOptions,
} from './useSupport.js'

import {
    ARTICLE_STATUSES,
    SUPPORT_PAGE_SIZES,
    SUPPORT_SORT_OPTIONS,
    formatSupportDate,
    formatSupportCount,
    getSupportStatusLabel,
    getSupportStatusTone,
    getSupportDeletionEligibility,
    truncateSupportText,
} from './support.utils.js'

import SupportArticleForm from './SupportArticleForm.jsx'

import './SupportArticles.css'

/* =========================================================
   FILTERS
========================================================= */

function ArticleFilters({
    filters,
    categories,
    categoriesLoading,
    disabled,
    onApply,
    onReset,
}) {
    const [draft, setDraft] = useState({
        search: filters.search ?? '',
        categoryId: filters.categoryId ?? '',
        status: filters.status ?? '',
        isFeatured: String(filters.isFeatured ?? ''),
        isPopular: String(filters.isPopular ?? ''),
        sort: filters.sort ?? 'newest',
    })

    useEffect(() => {
        setDraft({
            search: filters.search ?? '',
            categoryId: filters.categoryId ?? '',
            status: filters.status ?? '',
            isFeatured: String(filters.isFeatured ?? ''),
            isPopular: String(filters.isPopular ?? ''),
            sort: filters.sort ?? 'newest',
        })
    }, [
        filters.search,
        filters.categoryId,
        filters.status,
        filters.isFeatured,
        filters.isPopular,
        filters.sort,
    ])

    function change(name, value) {
        setDraft((previous) => ({
            ...previous,
            [name]: value,
        }))
    }

    function handleSubmit(event) {
        event.preventDefault()

        onApply({
            ...draft,
            search: draft.search.trim(),
        })
    }

    return (
        <form
            className="support-articles-filters"
            onSubmit={handleSubmit}
        >
            <fieldset disabled={disabled}>
                <div className="support-articles-filter-grid">
                    <label>
                        <span>Search articles</span>

                        <input
                            type="search"
                            maxLength={100}
                            value={draft.search}
                            placeholder="Search knowledge base"
                            onChange={(event) =>
                                change('search', event.target.value)
                            }
                        />
                    </label>

                    <label>
                        <span>Support category</span>

                        <select
                            value={draft.categoryId}
                            disabled={categoriesLoading}
                            onChange={(event) =>
                                change(
                                    'categoryId',
                                    event.target.value,
                                )
                            }
                        >
                            <option value="">
                                {categoriesLoading
                                    ? 'Loading categories...'
                                    : 'All categories'}
                            </option>

                            {categories.map((category) => (
                                <option
                                    key={category.id}
                                    value={category.id}
                                >
                                    {category.title}
                                    {!category.isActive
                                        ? ' (Inactive)'
                                        : ''}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        <span>Publication status</span>

                        <select
                            value={draft.status}
                            onChange={(event) =>
                                change('status', event.target.value)
                            }
                        >
                            <option value="">All statuses</option>

                            {ARTICLE_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                    {getSupportStatusLabel(status)}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        <span>Featured</span>

                        <select
                            value={draft.isFeatured}
                            onChange={(event) =>
                                change(
                                    'isFeatured',
                                    event.target.value,
                                )
                            }
                        >
                            <option value="">All articles</option>
                            <option value="true">Featured</option>
                            <option value="false">Not featured</option>
                        </select>
                    </label>

                    <label>
                        <span>Popular</span>

                        <select
                            value={draft.isPopular}
                            onChange={(event) =>
                                change(
                                    'isPopular',
                                    event.target.value,
                                )
                            }
                        >
                            <option value="">All articles</option>
                            <option value="true">Popular</option>
                            <option value="false">Not popular</option>
                        </select>
                    </label>

                    <label>
                        <span>Sort by</span>

                        <select
                            value={draft.sort}
                            onChange={(event) =>
                                change('sort', event.target.value)
                            }
                        >
                            {SUPPORT_SORT_OPTIONS.map((option) => (
                                <option
                                    key={option.value}
                                    value={option.value}
                                >
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>

                <div className="support-articles-actions">
                    <button
                        type="button"
                        onClick={onReset}
                    >
                        Reset filters
                    </button>

                    <button
                        type="submit"
                        className="support-articles-primary"
                    >
                        Apply filters
                    </button>
                </div>
            </fieldset>
        </form>
    )
}

/* =========================================================
   ARTICLE STATUS
========================================================= */

function ArticleStatus({ status }) {
    return (
        <span
            className="support-articles-status"
            data-tone={getSupportStatusTone(status)}
        >
            <span aria-hidden="true" />
            {getSupportStatusLabel(status)}
        </span>
    )
}

/* =========================================================
   ARTICLE DIRECTORY
========================================================= */

function ArticleTable({
    items,
    categories,
    canManage,
    busy,
    onOpen,
    onAction,
}) {
    const categoryMap = new Map(
        categories.map((category) => [
            String(category.id),
            category,
        ]),
    )

    return (
        <div className="support-articles-table-scroll">
            <table className="support-articles-table">
                <thead>
                    <tr>
                        <th scope="col">Article</th>
                        <th scope="col">Category</th>
                        <th scope="col">Status</th>
                        <th scope="col">Highlights</th>
                        <th scope="col">Views</th>
                        <th scope="col">Published</th>
                        <th scope="col">Updated</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>

                <tbody>
                    {items.map((record) => {
                        const category = categoryMap.get(
                            String(record.categoryId),
                        )

                        const deletion =
                            getSupportDeletionEligibility(
                                'articles',
                                record,
                            )

                        return (
                            <tr key={record.id}>
                                <td>
                                    <div className="support-articles-name">
                                        <button
                                            type="button"
                                            className="support-articles-name-button"
                                            disabled={busy}
                                            onClick={() =>
                                                onOpen(record.id)
                                            }
                                        >
                                            {record.title}
                                        </button>

                                        <code>{record.slug}</code>

                                        <small>
                                            {truncateSupportText(
                                                record.excerpt ||
                                                record.question ||
                                                '',
                                                120,
                                            ) || 'No excerpt'}
                                        </small>
                                    </div>
                                </td>

                                <td>
                                    {category?.title ||
                                        record.categoryTitle ||
                                        `Category #${record.categoryId}`}

                                    {category?.isActive === false && (
                                        <small className="support-articles-muted">
                                            Inactive category
                                        </small>
                                    )}
                                </td>

                                <td>
                                    <ArticleStatus
                                        status={record.status}
                                    />
                                </td>

                                <td>
                                    <div className="support-articles-highlights">
                                        {record.isFeatured && (
                                            <span>Featured</span>
                                        )}

                                        {record.isPopular && (
                                            <span>Popular</span>
                                        )}

                                        {!record.isFeatured &&
                                            !record.isPopular && '-'}
                                    </div>
                                </td>

                                <td>
                                    {formatSupportCount(
                                        record.viewCount,
                                    )}
                                </td>

                                <td>
                                    {formatSupportDate(
                                        record.publishedAt,
                                    )}
                                </td>

                                <td>
                                    {formatSupportDate(
                                        record.updatedAt ??
                                        record.createdAt,
                                    )}
                                </td>

                                <td>
                                    <div className="support-articles-row-actions">
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() =>
                                                onOpen(record.id)
                                            }
                                        >
                                            {canManage ? 'Edit' : 'View'}
                                        </button>

                                        {canManage && (
                                            <>
                                                <select
                                                    aria-label={
                                                        `Change status of ${record.title}`
                                                    }
                                                    value=""
                                                    disabled={busy}
                                                    onChange={(event) => {
                                                        const status =
                                                            event.target.value

                                                        if (status) {
                                                            onAction({
                                                                type: 'status',
                                                                record,
                                                                status,
                                                            })
                                                        }
                                                    }}
                                                >
                                                    <option value="">
                                                        Change status
                                                    </option>

                                                    {ARTICLE_STATUSES
                                                        .filter(
                                                            (status) =>
                                                                status !==
                                                                record.status,
                                                        )
                                                        .map((status) => (
                                                            <option
                                                                key={status}
                                                                value={status}
                                                            >
                                                                {getSupportStatusLabel(
                                                                    status,
                                                                )}
                                                            </option>
                                                        ))}
                                                </select>

                                                <button
                                                    type="button"
                                                    className="support-articles-danger"
                                                    disabled={
                                                        busy ||
                                                        !deletion.allowed
                                                    }
                                                    title={
                                                        deletion.allowed
                                                            ? 'Delete article'
                                                            : deletion.reason
                                                    }
                                                    onClick={() =>
                                                        onAction({
                                                            type: 'delete',
                                                            record,
                                                        })
                                                    }
                                                >
                                                    Delete
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        )
                    })}
                </tbody>
            </table>
        </div>
    )
}

/* =========================================================
   PAGINATION
========================================================= */

function ArticlePagination({
    pagination,
    filters,
    disabled,
    onPageChange,
    onPageSizeChange,
}) {
    const {
        page,
        limit,
        total,
        totalPages,
    } = pagination

    const first = total
        ? ((page - 1) * limit) + 1
        : 0

    const last = Math.min(page * limit, total)

    return (
        <footer className="support-articles-pagination">
            <span>
                Showing {formatSupportCount(first)}
                {' - '}
                {formatSupportCount(last)}
                {' of '}
                {formatSupportCount(total)} articles
            </span>

            <label>
                Rows per page

                <select
                    value={filters.limit}
                    disabled={disabled}
                    onChange={(event) =>
                        onPageSizeChange(
                            Number(event.target.value),
                        )
                    }
                >
                    {SUPPORT_PAGE_SIZES.map((size) => (
                        <option key={size} value={size}>
                            {size}
                        </option>
                    ))}
                </select>
            </label>

            <nav
                className="support-articles-actions"
                aria-label="Article pagination"
            >
                <button
                    type="button"
                    disabled={disabled || page <= 1}
                    onClick={() => onPageChange(page - 1)}
                >
                    Previous
                </button>

                <span>
                    Page {totalPages ? page : 0} of {totalPages}
                </span>

                <button
                    type="button"
                    disabled={
                        disabled ||
                        !totalPages ||
                        page >= totalPages
                    }
                    onClick={() => onPageChange(page + 1)}
                >
                    Next
                </button>
            </nav>
        </footer>
    )
}

/* =========================================================
   LOADING STATE
========================================================= */

function ArticleLoading() {
    return (
        <div
            className="support-articles-loading"
            role="status"
            aria-label="Loading knowledge base articles"
        >
            {Array.from({ length: 5 }, (_, index) => (
                <div
                    key={index}
                    className="support-articles-skeleton"
                    aria-hidden="true"
                >
                    <span />
                    <span />
                    <span />
                    <span />
                </div>
            ))}
        </div>
    )
}

/* =========================================================
   MAIN ARTICLE MANAGEMENT COMPONENT
========================================================= */

export default function SupportArticles({
    enabled = true,
    canManage = false,
    onChanged,
}) {
    const {
        filters,
        updateFilters,
        resetFilters,
        setPage,
        setPageSize,
    } = useSupportFilters('articles')

    const {
        items,
        pagination,
        loading,
        error,
        errorMessage,
        reload,
    } = useSupportList(
        'articles',
        filters,
        enabled,
    )

    const categoryLookup =
        useSupportCategoryOptions(enabled)

    const {
        busy,
        errorMessage: mutationError,
        changeStatus,
        remove,
        clearError,
    } = useSupportResourceActions('articles')

    const [editor, setEditor] = useState(null)
    const [pendingAction, setPendingAction] = useState(null)
    const [notice, setNotice] = useState('')

    useEffect(() => {
        if (!enabled) {
            setEditor(null)
            setPendingAction(null)
            setNotice('')
        }
    }, [enabled])

    useEffect(() => {
        if (
            enabled &&
            !loading &&
            !error &&
            filters.page > 1 &&
            pagination.totalPages < filters.page
        ) {
            setPage(Math.max(1, pagination.totalPages))
        }
    }, [
        enabled,
        loading,
        error,
        filters.page,
        pagination.totalPages,
        setPage,
    ])

    function refresh() {
        reload()
        categoryLookup.reload()
    }

    function notifyChanged(record, message) {
        setNotice(message)
        reload()
        onChanged?.(record)
    }

    function openCreate() {
        if (!canManage || busy || pendingAction) return

        setNotice('')

        setEditor({
            mode: 'create',
            id: null,
        })
    }

    function openRecord(id) {
        if (busy || pendingAction) return

        setNotice('')

        setEditor({
            mode: canManage ? 'edit' : 'view',
            id: String(id),
        })
    }

    function requestAction(action) {
        if (!canManage || busy || editor) return

        clearError()
        setNotice('')
        setPendingAction(action)
    }

    function cancelAction() {
        if (busy) return

        clearError()
        setPendingAction(null)
    }

    async function confirmAction() {
        if (!canManage || busy || !pendingAction) return

        const {
            type,
            record,
            status,
        } = pendingAction

        let result
        let message

        try {
            if (type === 'status') {
                if (
                    !ARTICLE_STATUSES.includes(status) ||
                    status === record.status
                ) {
                    return
                }

                result = await changeStatus(
                    record.id,
                    status,
                )

                message = 'Article status updated successfully.'
            } else if (type === 'delete') {
                const eligibility =
                    getSupportDeletionEligibility(
                        'articles',
                        record,
                    )

                if (!eligibility.allowed) return

                result = await remove(record.id)

                message = 'Article deleted successfully.'
            } else {
                return
            }
        } catch {
            return
        }

        setPendingAction(null)
        notifyChanged(result, message)
    }

    function handleSaved(record) {
        const message = editor?.mode === 'create'
            ? 'Article created successfully.'
            : 'Article updated successfully.'

        setEditor(null)
        notifyChanged(record, message)
    }

    if (!enabled) return null

    const blocked =
        busy ||
        Boolean(pendingAction) ||
        Boolean(editor)

    return (
        <section
            className="support-articles"
            aria-label="Knowledge base article management"
            aria-busy={loading}
        >
            <header className="support-articles-header">
                <div>
                    <h2>Knowledge base articles</h2>

                    <p>
                        Create, organize and publish helpful
                        customer support content.
                    </p>
                </div>

                <div className="support-articles-actions">
                    <button
                        type="button"
                        disabled={loading || blocked}
                        onClick={refresh}
                    >
                        Refresh
                    </button>

                    {canManage && (
                        <button
                            type="button"
                            className="support-articles-primary"
                            disabled={blocked}
                            onClick={openCreate}
                        >
                            + Add article
                        </button>
                    )}
                </div>
            </header>

            <ArticleFilters
                filters={filters}
                categories={categoryLookup.categories}
                categoriesLoading={categoryLookup.loading}
                disabled={loading || blocked}
                onApply={updateFilters}
                onReset={resetFilters}
            />

            {categoryLookup.error && (
                <div
                    className="support-articles-warning"
                    role="alert"
                >
                    <span>
                        Unable to load support categories.
                        {' '}
                        {categoryLookup.errorMessage}
                    </span>

                    <button
                        type="button"
                        onClick={categoryLookup.reload}
                    >
                        Retry categories
                    </button>
                </div>
            )}

            {notice && (
                <div
                    className="support-articles-notice"
                    role="status"
                >
                    <span>{notice}</span>

                    <button
                        type="button"
                        onClick={() => setNotice('')}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {pendingAction && canManage && (
                <section
                    className="support-articles-confirmation"
                    aria-label="Confirm article action"
                >
                    <h3>
                        {pendingAction.type === 'delete'
                            ? 'Delete article?'
                            : 'Change article status?'}
                    </h3>

                    <strong>
                        {pendingAction.record.title}
                    </strong>

                    {pendingAction.type === 'delete' ? (
                        <p>
                            Only eligible unpublished drafts
                            without recorded views can be deleted.
                            The server will verify eligibility.
                        </p>
                    ) : (
                        <>
                            <p>
                                Change status from
                                {' '}
                                {getSupportStatusLabel(
                                    pendingAction.record.status,
                                )}
                                {' to '}
                                {getSupportStatusLabel(
                                    pendingAction.status,
                                )}.
                            </p>

                            <p>
                                {pendingAction.status === 'published'
                                    ? 'Publishing requires valid article content and an active support category.'
                                    : 'Non-published articles cannot remain featured or popular. The server enforces publication rules.'}
                            </p>
                        </>
                    )}

                    {mutationError && (
                        <p
                            className="support-articles-error"
                            role="alert"
                        >
                            {mutationError}
                        </p>
                    )}

                    <div className="support-articles-actions">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={cancelAction}
                        >
                            Cancel
                        </button>

                        <button
                            type="button"
                            disabled={busy}
                            className={
                                pendingAction.type === 'delete'
                                    ? 'support-articles-danger'
                                    : 'support-articles-primary'
                            }
                            onClick={confirmAction}
                        >
                            {busy
                                ? 'Processing...'
                                : 'Confirm action'}
                        </button>
                    </div>
                </section>
            )}

            <article className="support-articles-panel">
                <header className="support-articles-panel-header">
                    <div>
                        <h3>Article directory</h3>

                        <p>
                            Manage drafts, published articles
                            and archived content.
                        </p>
                    </div>

                    {!loading && !error && (
                        <span>
                            {formatSupportCount(pagination.total)}
                            {' articles'}
                        </span>
                    )}
                </header>

                {loading ? (
                    <ArticleLoading />
                ) : error ? (
                    <div
                        className="support-articles-feedback"
                        role="alert"
                    >
                        <h3>Unable to load articles</h3>

                        <p>{errorMessage}</p>

                        <button
                            type="button"
                            onClick={reload}
                        >
                            Try again
                        </button>
                    </div>
                ) : items.length === 0 ? (
                    <div className="support-articles-feedback">
                        <h3>No articles found</h3>

                        <p>
                            Adjust your filters or create
                            a new knowledge base article.
                        </p>

                        <button
                            type="button"
                            disabled={blocked}
                            onClick={resetFilters}
                        >
                            Clear filters
                        </button>
                    </div>
                ) : (
                    <ArticleTable
                        items={items}
                        categories={categoryLookup.categories}
                        canManage={canManage}
                        busy={blocked}
                        onOpen={openRecord}
                        onAction={requestAction}
                    />
                )}

                {!loading && !error && (
                    <ArticlePagination
                        pagination={pagination}
                        filters={filters}
                        disabled={blocked}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />
                )}
            </article>

            <div className="support-articles-publication-note">
                <strong>Publication requirements</strong>

                <p>
                    Published status alone does not guarantee
                    customer visibility. The associated category
                    must be active and the article must have a
                    valid publication date.
                </p>
            </div>

            {editor && (
                <SupportArticleForm
                    key={`${editor.mode}-${editor.id ?? 'new'}`}
                    mode={editor.mode}
                    articleId={editor.id}
                    canManage={canManage}
                    onClose={() => setEditor(null)}
                    onSaved={handleSaved}
                />
            )}
        </section>
    )
}