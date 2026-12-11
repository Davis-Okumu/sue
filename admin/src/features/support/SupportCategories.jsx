import { useEffect, useState } from 'react'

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
    getSupportDeletionEligibility,
} from './support.utils.js'

import SupportCategoryForm from './SupportCategoryForm.jsx'

import './SupportCategories.css'

function CategoryFilters({
    filters,
    disabled,
    onApply,
    onReset,
}) {
    const [draft, setDraft] = useState({
        search: filters.search ?? '',
        isActive: String(filters.isActive ?? ''),
        isFeatured: String(filters.isFeatured ?? ''),
        sort: filters.sort ?? 'newest',
    })

    useEffect(() => {
        setDraft({
            search: filters.search ?? '',
            isActive: String(filters.isActive ?? ''),
            isFeatured: String(filters.isFeatured ?? ''),
            sort: filters.sort ?? 'newest',
        })
    }, [
        filters.search,
        filters.isActive,
        filters.isFeatured,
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
            className="support-categories-filters"
            onSubmit={handleSubmit}
        >
            <div className="support-categories-filter-grid">
                <label>
                    <span>Search categories</span>

                    <input
                        type="search"
                        value={draft.search}
                        maxLength={100}
                        placeholder="Search title or description"
                        onChange={(event) =>
                            change('search', event.target.value)
                        }
                    />
                </label>

                <label>
                    <span>Activation status</span>

                    <select
                        value={draft.isActive}
                        onChange={(event) =>
                            change('isActive', event.target.value)
                        }
                    >
                        <option value="">All statuses</option>
                        <option value="true">Active</option>
                        <option value="false">Inactive</option>
                    </select>
                </label>

                <label>
                    <span>Featured status</span>

                    <select
                        value={draft.isFeatured}
                        onChange={(event) =>
                            change('isFeatured', event.target.value)
                        }
                    >
                        <option value="">All categories</option>
                        <option value="true">Featured</option>
                        <option value="false">Not featured</option>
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

            <div className="support-categories-actions">
                <button
                    type="button"
                    disabled={disabled}
                    onClick={onReset}
                >
                    Reset filters
                </button>

                <button
                    type="submit"
                    className="support-categories-primary"
                    disabled={disabled}
                >
                    Apply filters
                </button>
            </div>
        </form>
    )
}

function CategoryStatus({ active }) {
    return (
        <span
            className="support-categories-status"
            data-active={active === true}
        >
            <span aria-hidden="true" />
            {active ? 'Active' : 'Inactive'}
        </span>
    )
}

function CategoryTable({
    items,
    canManage,
    busy,
    onOpen,
    onAction,
}) {
    return (
        <div className="support-categories-table-scroll">
            <table className="support-categories-table">
                <thead>
                    <tr>
                        <th scope="col">Category</th>
                        <th scope="col">Icon</th>
                        <th scope="col">Display order</th>
                        <th scope="col">Status</th>
                        <th scope="col">Featured</th>
                        <th scope="col">Updated</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>

                <tbody>
                    {items.map((record) => {
                        const deletion =
                            getSupportDeletionEligibility(
                                'categories',
                                record,
                            )

                        return (
                            <tr key={record.id}>
                                <td>
                                    <div className="support-categories-name">
                                        <button
                                            type="button"
                                            className="support-categories-name-button"
                                            disabled={busy}
                                            onClick={() => onOpen(record.id)}
                                        >
                                            {record.title}
                                        </button>

                                        <code>{record.slug}</code>

                                        <small>
                                            {truncateSupportText(
                                                record.description || '',
                                                120,
                                            ) || 'No description'}
                                        </small>
                                    </div>
                                </td>

                                <td>{record.icon || '-'}</td>

                                <td>{record.sortOrder ?? 0}</td>

                                <td>
                                    <CategoryStatus
                                        active={record.isActive}
                                    />
                                </td>

                                <td>
                                    {record.isFeatured
                                        ? 'Featured'
                                        : 'Not featured'}
                                </td>

                                <td>
                                    {formatSupportDate(
                                        record.updatedAt ??
                                        record.createdAt,
                                    )}
                                </td>

                                <td>
                                    <div className="support-categories-row-actions">
                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => onOpen(record.id)}
                                        >
                                            {canManage ? 'Edit' : 'View'}
                                        </button>

                                        {canManage && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        onAction({
                                                            type: 'activation',
                                                            record,
                                                        })
                                                    }
                                                >
                                                    {record.isActive
                                                        ? 'Deactivate'
                                                        : 'Activate'}
                                                </button>

                                                <button
                                                    type="button"
                                                    className="support-categories-danger"
                                                    disabled={
                                                        busy ||
                                                        !deletion.allowed
                                                    }
                                                    title={
                                                        deletion.allowed
                                                            ? 'Delete category'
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

function CategoryPagination({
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
        <footer className="support-categories-pagination">
            <span>
                Showing {formatSupportCount(first)}
                {' - '}
                {formatSupportCount(last)}
                {' of '}
                {formatSupportCount(total)} categories
            </span>

            <label>
                Rows per page

                <select
                    value={filters.limit}
                    disabled={disabled}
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
                className="support-categories-actions"
                aria-label="Category pagination"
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

function CategoryLoading() {
    return (
        <div
            className="support-categories-loading"
            role="status"
            aria-label="Loading support categories"
        >
            {Array.from({ length: 5 }, (_, index) => (
                <div
                    key={index}
                    className="support-categories-skeleton"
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

export default function SupportCategories({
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
    } = useSupportFilters('categories')

    const {
        items,
        pagination,
        loading,
        error,
        errorMessage,
        reload,
    } = useSupportList(
        'categories',
        filters,
        enabled,
    )

    const {
        busy,
        errorMessage: mutationError,
        setActive,
        remove,
        clearError,
    } = useSupportResourceActions('categories')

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

    function notifyChanged(record, message) {
        setNotice(message)
        reload()
        onChanged?.(record)
    }

    function openCreate() {
        if (!canManage || busy) return

        setNotice('')
        setEditor({
            mode: 'create',
            id: null,
        })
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
            if (type === 'activation') {
                result = await setActive(
                    record.id,
                    !record.isActive,
                )

                message = record.isActive
                    ? 'Category deactivated successfully.'
                    : 'Category activated successfully.'
            } else if (type === 'delete') {
                const eligibility =
                    getSupportDeletionEligibility(
                        'categories',
                        record,
                    )

                if (!eligibility.allowed) return

                result = await remove(record.id)

                message = 'Category deleted successfully.'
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
            ? 'Category created successfully.'
            : 'Category updated successfully.'

        setEditor(null)
        notifyChanged(record, message)
    }

    if (!enabled) return null

    return (
        <section
            className="support-categories"
            aria-label="Support category management"
            aria-busy={loading}
        >
            <header className="support-categories-header">
                <div>
                    <h2>Support categories</h2>

                    <p>
                        Organize knowledge base content and
                        manage customer-facing support topics.
                    </p>
                </div>

                <div className="support-categories-actions">
                    <button
                        type="button"
                        disabled={loading || busy}
                        onClick={reload}
                    >
                        Refresh
                    </button>

                    {canManage && (
                        <button
                            type="button"
                            className="support-categories-primary"
                            disabled={busy || Boolean(pendingAction)}
                            onClick={openCreate}
                        >
                            + Add category
                        </button>
                    )}
                </div>
            </header>

            <CategoryFilters
                filters={filters}
                disabled={loading || busy}
                onApply={updateFilters}
                onReset={resetFilters}
            />

            {notice && (
                <div
                    className="support-categories-notice"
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
                    className="support-categories-confirmation"
                    aria-label="Confirm category action"
                >
                    <h3>
                        {pendingAction.type === 'delete'
                            ? 'Delete category?'
                            : pendingAction.record.isActive
                                ? 'Deactivate category?'
                                : 'Activate category?'}
                    </h3>

                    <strong>
                        {pendingAction.record.title}
                    </strong>

                    <p>
                        {pendingAction.type === 'delete'
                            ? 'Only inactive categories without associated articles can be deleted. The server will verify eligibility.'
                            : pendingAction.record.isActive
                                ? 'The category will be hidden from customers and its featured status will be removed.'
                                : 'The category will become active.'}
                    </p>

                    {mutationError && (
                        <p
                            className="support-categories-error"
                            role="alert"
                        >
                            {mutationError}
                        </p>
                    )}

                    <div className="support-categories-actions">
                        <button
                            type="button"
                            disabled={busy}
                            onClick={cancelAction}
                        >
                            Cancel
                        </button>

                        <button
                            type="button"
                            className={
                                pendingAction.type === 'delete'
                                    ? 'support-categories-danger'
                                    : 'support-categories-primary'
                            }
                            disabled={busy}
                            onClick={confirmAction}
                        >
                            {busy
                                ? 'Processing...'
                                : 'Confirm action'}
                        </button>
                    </div>
                </section>
            )}

            <article className="support-categories-panel">
                <header className="support-categories-panel-header">
                    <div>
                        <h3>Category directory</h3>

                        <p>
                            Manage active, inactive and
                            featured support categories.
                        </p>
                    </div>

                    {!loading && !error && (
                        <span>
                            {formatSupportCount(pagination.total)}
                            {' categories'}
                        </span>
                    )}
                </header>

                {loading ? (
                    <CategoryLoading />
                ) : error ? (
                    <div
                        className="support-categories-feedback"
                        role="alert"
                    >
                        <h3>Unable to load categories</h3>
                        <p>{errorMessage}</p>

                        <button type="button" onClick={reload}>
                            Try again
                        </button>
                    </div>
                ) : items.length === 0 ? (
                    <div className="support-categories-feedback">
                        <h3>No categories found</h3>

                        <p>
                            Adjust your filters or create
                            a new support category.
                        </p>

                        <button
                            type="button"
                            onClick={resetFilters}
                        >
                            Clear filters
                        </button>
                    </div>
                ) : (
                    <CategoryTable
                        items={items}
                        canManage={canManage}
                        busy={busy || Boolean(pendingAction)}
                        onOpen={openRecord}
                        onAction={requestAction}
                    />
                )}

                {!loading && !error && (
                    <CategoryPagination
                        pagination={pagination}
                        filters={filters}
                        disabled={busy || Boolean(pendingAction)}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />
                )}
            </article>

            {editor && (
                <SupportCategoryForm
                    key={`${editor.mode}-${editor.id ?? 'new'}`}
                    mode={editor.mode}
                    categoryId={editor.id}
                    canManage={canManage}
                    onClose={() => setEditor(null)}
                    onSaved={handleSaved}
                />
            )}
        </section>
    )
}