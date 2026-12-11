import {
    useEffect,
    useState,
} from 'react'

import {
    useSupportFilters,
    useSupportList,
    useSupportResourceActions,
} from './useSupport.js'

import {
    SUPPORT_PAGE_SIZES,
    SUPPORT_SORT_OPTIONS,
    formatSupportDate,
    formatSupportCount,
    truncateSupportText,
} from './support.utils.js'

import SupportFaqForm from './SupportFaqForm.jsx'

import './SupportFaqs.css'

function FaqFilters({
    filters,
    onApply,
    onReset,
    disabled,
}) {
    const [search, setSearch] = useState(
        filters.search ?? '',
    )

    const [category, setCategory] = useState(
        filters.category ?? '',
    )

    const [isPublished, setIsPublished] = useState(
        String(filters.isPublished ?? ''),
    )

    const [sort, setSort] = useState(
        filters.sort ?? 'newest',
    )

    useEffect(() => {
        setSearch(filters.search ?? '')
        setCategory(filters.category ?? '')
        setIsPublished(String(filters.isPublished ?? ''))
        setSort(filters.sort ?? 'newest')
    }, [
        filters.search,
        filters.category,
        filters.isPublished,
        filters.sort,
    ])

    function handleSubmit(event) {
        event.preventDefault()

        onApply({
            search: search.trim(),
            category: category.trim(),
            isPublished,
            sort,
        })
    }

    return (
        <form
            className="support-faqs-filters"
            onSubmit={handleSubmit}
        >
            <div className="support-faqs-filter-grid">
                <label className="support-faqs-field">
                    <span>Search FAQs</span>

                    <input
                        type="search"
                        value={search}
                        maxLength={100}
                        placeholder="Search questions or answers"
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                    />
                </label>

                <label className="support-faqs-field">
                    <span>Category</span>

                    <input
                        value={category}
                        maxLength={100}
                        placeholder="All categories"
                        onChange={(event) =>
                            setCategory(event.target.value)
                        }
                    />
                </label>

                <label className="support-faqs-field">
                    <span>Publication status</span>

                    <select
                        value={isPublished}
                        onChange={(event) =>
                            setIsPublished(event.target.value)
                        }
                    >
                        <option value="">All statuses</option>
                        <option value="true">Published</option>
                        <option value="false">Unpublished</option>
                    </select>
                </label>

                <label className="support-faqs-field">
                    <span>Sort by</span>

                    <select
                        value={sort}
                        onChange={(event) =>
                            setSort(event.target.value)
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

            <div className="support-faqs-actions">
                <button
                    type="button"
                    className="support-faqs-button"
                    disabled={disabled}
                    onClick={onReset}
                >
                    Reset filters
                </button>

                <button
                    type="submit"
                    className="support-faqs-button support-faqs-button--primary"
                    disabled={disabled}
                >
                    Apply filters
                </button>
            </div>
        </form>
    )
}

function FaqStatus({ published }) {
    return (
        <span
            className="support-faqs-status"
            data-published={published === true}
        >
            <span aria-hidden="true" />

            {published ? 'Published' : 'Unpublished'}
        </span>
    )
}

function FaqTable({
    items,
    canManage,
    busy,
    onEdit,
    onAction,
}) {
    return (
        <div className="support-faqs-table-scroll">
            <table className="support-faqs-table">
                <thead>
                    <tr>
                        <th scope="col">Question and answer</th>
                        <th scope="col">Category</th>
                        <th scope="col">Display order</th>
                        <th scope="col">Status</th>
                        <th scope="col">Updated</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>

                <tbody>
                    {items.map((record) => (
                        <tr key={record.id}>
                            <td>
                                <div className="support-faqs-question">
                                    <button
                                        type="button"
                                        className="support-faqs-question-button"
                                        disabled={busy}
                                        onClick={() => onEdit(record.id)}
                                    >
                                        {record.question}
                                    </button>

                                    <span>
                                        {truncateSupportText(
                                            record.answer,
                                            140,
                                        )}
                                    </span>
                                </div>
                            </td>

                            <td>
                                <span className="support-faqs-category">
                                    {record.category || '-'}
                                </span>
                            </td>

                            <td>{record.sortOrder ?? 0}</td>

                            <td>
                                <FaqStatus
                                    published={record.isPublished}
                                />
                            </td>

                            <td>
                                {formatSupportDate(
                                    record.updatedAt ?? record.createdAt,
                                )}
                            </td>

                            <td>
                                <div className="support-faqs-row-actions">
                                    <button
                                        type="button"
                                        className="support-faqs-button support-faqs-button--small"
                                        disabled={busy}
                                        onClick={() => onEdit(record.id)}
                                    >
                                        {canManage ? 'Edit' : 'View'}
                                    </button>

                                    {canManage && (
                                        <>
                                            <button
                                                type="button"
                                                className="support-faqs-button support-faqs-button--small"
                                                disabled={busy}
                                                onClick={() => onAction({
                                                    type: 'publication',
                                                    record,
                                                })}
                                            >
                                                {record.isPublished
                                                    ? 'Unpublish'
                                                    : 'Publish'}
                                            </button>

                                            <button
                                                type="button"
                                                className="support-faqs-button support-faqs-button--small support-faqs-button--danger"
                                                disabled={busy || record.isPublished !== false}
                                                title={
                                                    record.isPublished !== false
                                                        ? 'Unpublish this FAQ before deleting it.'
                                                        : 'Delete this FAQ'
                                                }
                                                onClick={() => onAction({
                                                    type: 'delete',
                                                    record,
                                                })}
                                            >
                                                Delete
                                            </button>
                                        </>
                                    )}
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

function FaqPagination({
    pagination,
    filters,
    loading,
    onPageChange,
    onPageSizeChange,
}) {
    const { page, total, totalPages, limit } = pagination

    const first = total > 0
        ? ((page - 1) * limit) + 1
        : 0

    const last = Math.min(page * limit, total)

    return (
        <footer className="support-faqs-pagination">
            <div>
                Showing {formatSupportCount(first)}
                {' - '}
                {formatSupportCount(last)}
                {' of '}
                {formatSupportCount(total)} FAQs
            </div>

            <label>
                Rows per page

                <select
                    value={filters.limit}
                    disabled={loading}
                    onChange={(event) =>
                        onPageSizeChange(Number(event.target.value))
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
                className="support-faqs-actions"
                aria-label="FAQ pagination"
            >
                <button
                    type="button"
                    className="support-faqs-button support-faqs-button--small"
                    disabled={loading || page <= 1}
                    onClick={() => onPageChange(page - 1)}
                >
                    Previous
                </button>

                <span>
                    Page {totalPages ? page : 0} of {totalPages}
                </span>

                <button
                    type="button"
                    className="support-faqs-button support-faqs-button--small"
                    disabled={
                        loading ||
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

function FaqLoading() {
    return (
        <div
            className="support-faqs-loading"
            role="status"
            aria-label="Loading FAQs"
        >
            {Array.from({ length: 5 }, (_, index) => (
                <div
                    key={index}
                    className="support-faqs-skeleton"
                    aria-hidden="true"
                >
                    <span />
                    <span />
                    <span />
                </div>
            ))}
        </div>
    )
}

export default function SupportFaqs({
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
    } = useSupportFilters('faqs')

    const {
        items,
        pagination,
        loading,
        error,
        errorMessage,
        reload,
    } = useSupportList(
        'faqs',
        filters,
        enabled,
    )

    const {
        busy,
        errorMessage: mutationError,
        setPublished,
        remove,
        clearError,
    } = useSupportResourceActions('faqs')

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
            items.length === 0
        ) {
            setPage(
                Math.max(
                    1,
                    Math.min(
                        filters.page - 1,
                        pagination.totalPages || 1,
                    ),
                ),
            )
        }
    }, [
        enabled,
        loading,
        error,
        filters.page,
        items.length,
        pagination.totalPages,
        setPage,
    ])

    function notifyChanged(record, message) {
        setNotice(message)
        reload()
        onChanged?.(record)
    }

    function openCreate() {
        if (!canManage || busy) return

        setNotice('')
        setEditor({ mode: 'create', id: null })
    }

    function openRecord(id) {
        if (busy) return

        setNotice('')
        setEditor({
            mode: canManage ? 'edit' : 'view',
            id: String(id),
        })
    }

    function requestAction(action) {
        if (!canManage || busy) return

        clearError()

        if (
            action.type === 'delete' &&
            action.record?.isPublished !== false
        ) {
            setPendingAction(null)
            setNotice('Unpublish this FAQ before deleting it.')
            return
        }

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

        const { type, record } = pendingAction

        let result
        let message

        try {
            if (type === 'publication') {
                result = await setPublished(
                    record.id,
                    !record.isPublished,
                )

                message = record.isPublished
                    ? 'FAQ unpublished successfully.'
                    : 'FAQ published successfully.'
            } else if (type === 'delete') {
                if (record.isPublished !== false) {
                    setPendingAction(null)
                    setNotice('Unpublish this FAQ before deleting it.')
                    return
                }

                result = await remove(record.id)
                message = 'FAQ deleted successfully.'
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
            ? 'FAQ created successfully.'
            : 'FAQ updated successfully.'

        setEditor(null)
        notifyChanged(record, message)
    }

    if (!enabled) return null

    return (
        <section
            className="support-faqs"
            aria-label="FAQ management"
            aria-busy={loading}
        >
            <header className="support-faqs-header">
                <div>
                    <h2>Frequently asked questions</h2>

                    <p>
                        Manage customer-facing questions,
                        answers and publication settings.
                    </p>
                </div>

                <div className="support-faqs-actions">
                    <button
                        type="button"
                        className="support-faqs-button"
                        disabled={loading || busy}
                        onClick={reload}
                    >
                        Refresh
                    </button>

                    {canManage && (
                        <button
                            type="button"
                            className="support-faqs-button support-faqs-button--primary"
                            disabled={busy}
                            onClick={openCreate}
                        >
                            + Add FAQ
                        </button>
                    )}
                </div>
            </header>

            <FaqFilters
                filters={filters}
                onApply={updateFilters}
                onReset={resetFilters}
                disabled={loading || busy}
            />

            {notice && (
                <div
                    className="support-faqs-notice"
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
                    className="support-faqs-confirmation"
                    aria-label="Confirm FAQ action"
                >
                    <h3>
                        {pendingAction.type === 'delete'
                            ? 'Delete FAQ?'
                            : 'Change publication status?'}
                    </h3>

                    <strong>
                        {pendingAction.record.question}
                    </strong>

                    <p>
                        {pendingAction.type === 'delete'
                            ? 'This permanently removes the FAQ. This action cannot be undone.'
                            : pendingAction.record.isPublished
                                ? 'This FAQ will be hidden from customers.'
                                : 'This FAQ will become available to customers.'}
                    </p>

                    {mutationError && (
                        <p
                            className="support-faqs-error"
                            role="alert"
                        >
                            {mutationError}
                        </p>
                    )}

                    <div className="support-faqs-actions">
                        <button
                            type="button"
                            className="support-faqs-button"
                            disabled={busy}
                            onClick={cancelAction}
                        >
                            Cancel
                        </button>

                        <button
                            type="button"
                            className={
                                pendingAction.type === 'delete'
                                    ? 'support-faqs-button support-faqs-button--danger'
                                    : 'support-faqs-button support-faqs-button--primary'
                            }
                            disabled={busy}
                            onClick={confirmAction}
                        >
                            {busy
                                ? 'Processing...'
                                : pendingAction.type === 'delete'
                                    ? 'Confirm deletion'
                                    : 'Confirm change'}
                        </button>
                    </div>
                </section>
            )}

            <article className="support-faqs-panel">
                <header className="support-faqs-panel-header">
                    <div>
                        <h3>FAQ directory</h3>

                        <p>
                            Published and unpublished
                            customer support content.
                        </p>
                    </div>

                    {!loading && !error && (
                        <span>
                            {formatSupportCount(pagination.total)}
                            {' FAQs'}
                        </span>
                    )}
                </header>

                {loading ? (
                    <FaqLoading />
                ) : error ? (
                    <div
                        className="support-faqs-feedback"
                        role="alert"
                    >
                        <h3>Unable to load FAQs</h3>
                        <p>{errorMessage}</p>

                        <button
                            type="button"
                            className="support-faqs-button"
                            onClick={reload}
                        >
                            Try again
                        </button>
                    </div>
                ) : items.length === 0 ? (
                    <div className="support-faqs-feedback">
                        <h3>No FAQs found</h3>

                        <p>
                            Create a new FAQ or adjust
                            the current filters.
                        </p>

                        <button
                            type="button"
                            className="support-faqs-button"
                            onClick={resetFilters}
                        >
                            Clear filters
                        </button>
                    </div>
                ) : (
                    <FaqTable
                        items={items}
                        canManage={canManage}
                        busy={busy || Boolean(pendingAction)}
                        onEdit={openRecord}
                        onAction={requestAction}
                    />
                )}

                {!loading && !error && (
                    <FaqPagination
                        pagination={pagination}
                        filters={filters}
                        loading={loading}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />
                )}
            </article>

            {editor && (
                <SupportFaqForm
                    key={`${editor.mode}-${editor.id ?? 'new'}`}
                    mode={editor.mode}
                    faqId={editor.id}
                    canManage={canManage}
                    onClose={() => setEditor(null)}
                    onSaved={handleSaved}
                />
            )}
        </section>
    )
}
