import {
    useEffect,
    useState,
} from 'react'

import {
    useSupportFilters,
    useSupportList,
} from './useSupport.js'

import {
    MESSAGE_STATUSES,
    SUPPORT_PAGE_SIZES,
    SUPPORT_SORT_OPTIONS,
    getSupportStatusLabel,
    getSupportStatusTone,
    formatSupportDate,
    formatSupportCount,
    truncateSupportText,
} from './support.utils.js'

import {
    assertSupportId,
} from './support.api.js'

import SupportMessageDetails from './SupportMessageDetails.jsx'

import './SupportMessages.css'

/* =========================================================
   FILTER FORM
========================================================= */

function MessageFilters({
    filters,
    onApply,
    onReset,
    disabled,
}) {
    const [search, setSearch] = useState(filters.search)
    const [category, setCategory] = useState(filters.category)
    const [customerId, setCustomerId] = useState(filters.customerId)
    const [status, setStatus] = useState(filters.status)
    const [sort, setSort] = useState(filters.sort)
    const [error, setError] = useState('')

    useEffect(() => {
        setSearch(filters.search)
        setCategory(filters.category)
        setCustomerId(filters.customerId)
        setStatus(filters.status)
        setSort(filters.sort)
        setError('')
    }, [
        filters.search,
        filters.category,
        filters.customerId,
        filters.status,
        filters.sort,
    ])

    function handleSubmit(event) {
        event.preventDefault()

        const identifier = customerId.trim()

        if (identifier) {
            try {
                assertSupportId(identifier)
            } catch {
                setError('Enter a valid customer ID.')
                return
            }
        }

        setError('')

        onApply({
            search: search.trim(),
            category: category.trim(),
            customerId: identifier,
            status,
            sort,
        })
    }

    function handleReset() {
        setSearch('')
        setCategory('')
        setCustomerId('')
        setStatus('')
        setSort('newest')
        setError('')

        onReset()
    }

    return (
        <form
            className="support-messages-filters"
            onSubmit={handleSubmit}
        >
            <div className="support-messages-filter-grid">
                <label className="support-messages-field support-messages-field--search">
                    <span>Search messages</span>

                    <input
                        type="search"
                        value={search}
                        maxLength={100}
                        placeholder="Name, email or subject"
                        onChange={(event) => setSearch(
                            event.target.value,
                        )}
                    />
                </label>

                <label className="support-messages-field">
                    <span>Status</span>

                    <select
                        value={status}
                        onChange={(event) => setStatus(
                            event.target.value,
                        )}
                    >
                        <option value="">All statuses</option>

                        {MESSAGE_STATUSES.map((value) => (
                            <option
                                key={value}
                                value={value}
                            >
                                {getSupportStatusLabel(value)}
                            </option>
                        ))}
                    </select>
                </label>

                <label className="support-messages-field">
                    <span>Category</span>

                    <input
                        type="text"
                        value={category}
                        maxLength={100}
                        placeholder="All categories"
                        onChange={(event) => setCategory(
                            event.target.value,
                        )}
                    />
                </label>

                <label className="support-messages-field">
                    <span>Customer ID</span>

                    <input
                        type="text"
                        inputMode="numeric"
                        value={customerId}
                        maxLength={20}
                        placeholder="Optional ID"
                        onChange={(event) => setCustomerId(
                            event.target.value,
                        )}
                    />
                </label>

                <label className="support-messages-field">
                    <span>Sort by</span>

                    <select
                        value={sort}
                        onChange={(event) => setSort(
                            event.target.value,
                        )}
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

            {error && (
                <p
                    className="support-messages-error-text"
                    role="alert"
                >
                    {error}
                </p>
            )}

            <div className="support-messages-filter-actions">
                <button
                    type="button"
                    className="support-messages-button"
                    disabled={disabled}
                    onClick={handleReset}
                >
                    Reset filters
                </button>

                <button
                    type="submit"
                    className="support-messages-button support-messages-button--primary"
                    disabled={disabled}
                >
                    Apply filters
                </button>
            </div>
        </form>
    )
}

/* =========================================================
   STATUS BADGE
========================================================= */

function MessageStatus({ status }) {
    return (
        <span
            className="support-messages-status"
            data-tone={getSupportStatusTone(status)}
        >
            <span aria-hidden="true" />

            {getSupportStatusLabel(status)}
        </span>
    )
}

/* =========================================================
   CUSTOMER AVATAR
========================================================= */

function CustomerAvatar({ name }) {
    const initials = String(name ?? '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('')

    return (
        <span
            className="support-messages-avatar"
            aria-hidden="true"
        >
            {initials || '?'}
        </span>
    )
}

/* =========================================================
   MESSAGES TABLE
========================================================= */

function MessagesTable({
    items,
    onSelect,
}) {
    return (
        <div className="support-messages-table-scroll">
            <table className="support-messages-table">
                <caption className="support-messages-sr-only">
                    Customer support messages
                </caption>

                <thead>
                    <tr>
                        <th scope="col">Customer</th>
                        <th scope="col">Subject</th>
                        <th scope="col">Category</th>
                        <th scope="col">Status</th>
                        <th scope="col">Received</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>

                <tbody>
                    {items.map((record) => (
                        <tr
                            key={record.id}
                            data-status={record.status}
                        >
                            <td>
                                <div className="support-messages-customer">
                                    <CustomerAvatar
                                        name={record.name}
                                    />

                                    <div>
                                        <strong>
                                            {record.name || 'Unknown sender'}
                                        </strong>

                                        <span>
                                            {record.email || '-'}
                                        </span>

                                        <small>
                                            {record.customerId
                                                ? 'Registered customer'
                                                : 'Guest enquiry'}
                                        </small>
                                    </div>
                                </div>
                            </td>

                            <td>
                                <div className="support-messages-subject">
                                    <button
                                        type="button"
                                        className="support-messages-subject-button"
                                        onClick={() => onSelect(record.id)}
                                    >
                                        {record.subject || 'Customer enquiry'}
                                    </button>

                                    <span>
                                        {truncateSupportText(
                                            record.message,
                                            100,
                                        )}
                                    </span>
                                </div>
                            </td>

                            <td>
                                <span className="support-messages-category">
                                    {record.category || '-'}
                                </span>
                            </td>

                            <td>
                                <MessageStatus
                                    status={record.status}
                                />
                            </td>

                            <td>
                                <span className="support-messages-date">
                                    {formatSupportDate(
                                        record.createdAt,
                                    )}
                                </span>
                            </td>

                            <td>
                                <button
                                    type="button"
                                    className="support-messages-button support-messages-button--small"
                                    aria-label={`View message ${record.id}`}
                                    onClick={() => onSelect(record.id)}
                                >
                                    View
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

/* =========================================================
   PAGINATION
========================================================= */

function MessagesPagination({
    pagination,
    filters,
    loading,
    onPageChange,
    onPageSizeChange,
}) {
    const total = pagination.total
    const page = pagination.page
    const totalPages = pagination.totalPages

    const first = total > 0
        ? ((page - 1) * pagination.limit) + 1
        : 0

    const last = Math.min(
        page * pagination.limit,
        total,
    )

    return (
        <footer className="support-messages-pagination">
            <div className="support-messages-pagination-info">
                <span>
                    Showing {formatSupportCount(first)}
                    {' - '}
                    {formatSupportCount(last)}
                    {' of '}
                    {formatSupportCount(total)} messages
                </span>

                <label>
                    Rows per page

                    <select
                        value={filters.limit}
                        disabled={loading}
                        onChange={(event) => onPageSizeChange(
                            Number(event.target.value),
                        )}
                    >
                        {SUPPORT_PAGE_SIZES.map((size) => (
                            <option
                                key={size}
                                value={size}
                            >
                                {size}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <nav
                className="support-messages-pagination-controls"
                aria-label="Messages pagination"
            >
                <button
                    type="button"
                    className="support-messages-button support-messages-button--small"
                    disabled={loading || page <= 1}
                    onClick={() => onPageChange(page - 1)}
                >
                    Previous
                </button>

                <span>
                    Page {totalPages ? page : 0}
                    {' of '}
                    {totalPages}
                </span>

                <button
                    type="button"
                    className="support-messages-button support-messages-button--small"
                    disabled={
                        loading ||
                        totalPages === 0 ||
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

function MessagesLoading() {
    return (
        <div
            className="support-messages-loading"
            role="status"
        >
            <span className="support-messages-sr-only">
                Loading customer messages.
            </span>

            {Array.from({ length: 6 }, (_, index) => (
                <div
                    key={index}
                    className="support-messages-skeleton"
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
   MAIN CUSTOMER MESSAGES COMPONENT
========================================================= */

export default function SupportMessages({
    enabled = true,
    canManage = true,
    onChanged,
}) {
    const {
        filters,
        updateFilters,
        setPage,
        setPageSize,
        resetFilters,
    } = useSupportFilters('messages')

    const {
        items,
        pagination,
        loading,
        error,
        errorMessage,
        reload,
    } = useSupportList(
        'messages',
        filters,
        enabled,
    )

    const [selectedId, setSelectedId] = useState(null)
    const [notice, setNotice] = useState('')

    useEffect(() => {
        if (!enabled) {
            setSelectedId(null)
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

    function handleSelect(id) {
        setNotice('')
        setSelectedId(String(id))
    }

    function handleChanged(record) {
        setNotice(
            `Message status updated to ${getSupportStatusLabel(record.status).toLowerCase()}.`,
        )

        reload()

        if (typeof onChanged === 'function') {
            onChanged(record)
        }
    }

    if (!enabled) {
        return null
    }

    return (
        <section
            className="support-messages"
            aria-label="Customer support messages"
            aria-busy={loading}
        >
            <header className="support-messages-header">
                <div>
                    <h2>Customer messages</h2>

                    <p>
                        Review customer enquiries and manage
                        their resolution status.
                    </p>
                </div>

                <button
                    type="button"
                    className="support-messages-button"
                    disabled={loading}
                    onClick={reload}
                >
                    {loading ? 'Refreshing...' : 'Refresh messages'}
                </button>
            </header>

            <MessageFilters
                filters={filters}
                onApply={updateFilters}
                onReset={resetFilters}
                disabled={loading}
            />

            {notice && (
                <div
                    className="support-messages-notice"
                    role="status"
                >
                    <span>{notice}</span>

                    <button
                        type="button"
                        onClick={() => setNotice('')}
                        aria-label="Dismiss notification"
                    >
                        Dismiss
                    </button>
                </div>
            )}

            <article className="support-messages-panel">
                <header className="support-messages-panel-header">
                    <div>
                        <h3>Message inbox</h3>

                        <p>
                            Original customer submissions
                            are preserved.
                        </p>
                    </div>

                    {!loading && !error && (
                        <span className="support-messages-total">
                            {formatSupportCount(pagination.total)}
                            {' messages'}
                        </span>
                    )}
                </header>

                {loading ? (
                    <MessagesLoading />
                ) : error ? (
                    <div
                        className="support-messages-feedback"
                        role="alert"
                    >
                        <h3>Unable to load messages</h3>

                        <p>{errorMessage}</p>

                        <button
                            type="button"
                            className="support-messages-button"
                            onClick={reload}
                        >
                            Try again
                        </button>
                    </div>
                ) : items.length === 0 ? (
                    <div className="support-messages-feedback">
                        <h3>No messages found</h3>

                        <p>
                            No customer messages match
                            the current filters.
                        </p>

                        <button
                            type="button"
                            className="support-messages-button"
                            onClick={resetFilters}
                        >
                            Clear filters
                        </button>
                    </div>
                ) : (
                    <MessagesTable
                        items={items}
                        onSelect={handleSelect}
                    />
                )}

                {!error && !loading && (
                    <MessagesPagination
                        pagination={pagination}
                        filters={filters}
                        loading={loading}
                        onPageChange={setPage}
                        onPageSizeChange={setPageSize}
                    />
                )}
            </article>

            <aside className="support-messages-policy">
                <strong>Message integrity</strong>

                <p>
                    Customer submissions cannot be edited or
                    deleted through this dashboard. Only
                    permitted message status changes are
                    available.
                </p>
            </aside>

            {selectedId !== null && (
                <SupportMessageDetails
                    key={selectedId}
                    messageId={selectedId}
                    canManage={canManage}
                    onClose={() => setSelectedId(null)}
                    onChanged={handleChanged}
                />
            )}
        </section>
    )
}