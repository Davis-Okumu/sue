import {
    ArrowUp,
    ArrowDown,
    ArrowUpDown,
} from 'lucide-react'

import FeedbackState from '../feedback/FeedbackState.jsx'

import './DataTable.css'

export default function DataTable({
    columns = [],
    rows = [],
    rowKey = 'id',
    loading = false,
    error = null,
    onRetry,
    emptyTitle = 'No records found',
    emptyDescription,
    sort,
    onSort,
    caption = 'Business records',
}) {
    const safeRows = Array.isArray(rows) ? rows : []

    function getRowKey(row) {
        return typeof rowKey === 'function'
            ? rowKey(row)
            : row[rowKey]
    }

    if (loading) {
        return (
            <div className="sue-table-container">
                <FeedbackState type="loading" />
            </div>
        )
    }

    if (error) {
        return (
            <div className="sue-table-container">
                <FeedbackState
                    type="error"
                    description={
                        typeof error === 'string'
                            ? error
                            : error.message
                    }
                    onRetry={onRetry}
                />
            </div>
        )
    }

    if (safeRows.length === 0) {
        return (
            <div className="sue-table-container">
                <FeedbackState
                    type="empty"
                    title={emptyTitle}
                    description={emptyDescription}
                />
            </div>
        )
    }

    return (
        <div className="sue-table-container">
            <div
                className="sue-table-scroll"
                role="region"
                aria-label={caption}
                tabIndex={0}
            >
                <table className="sue-data-table">
                    <caption className="sue-table-caption">
                        {caption}
                    </caption>

                    <thead>
                        <tr>
                            {columns.map((column) => {
                                const sortable =
                                    column.sortable &&
                                    typeof onSort === 'function'

                                const active =
                                    sort?.key === column.key

                                const direction =
                                    active &&
                                    sort?.direction === 'desc'
                                        ? 'desc'
                                        : 'asc'

                                const SortIcon = !active
                                    ? ArrowUpDown
                                    : direction === 'asc'
                                        ? ArrowUp
                                        : ArrowDown

                                return (
                                    <th
                                        key={column.key}
                                        scope="col"
                                        style={{
                                            width: column.width,
                                            textAlign: column.align,
                                        }}
                                        aria-sort={
                                            sortable
                                                ? active
                                                    ? direction === 'asc'
                                                        ? 'ascending'
                                                        : 'descending'
                                                    : 'none'
                                                : undefined
                                        }
                                    >
                                        {sortable ? (
                                            <button
                                                type="button"
                                                className="sue-table-sort"
                                                onClick={() =>
                                                    onSort({
                                                        key: column.key,
                                                        direction:
                                                            active &&
                                                            direction === 'asc'
                                                                ? 'desc'
                                                                : 'asc',
                                                    })
                                                }
                                            >
                                                {column.label}

                                                <SortIcon
                                                    size={14}
                                                    aria-hidden="true"
                                                />
                                            </button>
                                        ) : column.label}
                                    </th>
                                )
                            })}
                        </tr>
                    </thead>

                    <tbody>
                        {safeRows.map((row) => (
                            <tr key={getRowKey(row)}>
                                {columns.map((column) => (
                                    <td
                                        key={column.key}
                                        style={{
                                            textAlign: column.align,
                                        }}
                                        className={
                                            column.className || ''
                                        }
                                    >
                                        {typeof column.render === 'function'
                                            ? column.render(row)
                                            : row[column.key] == null
                                                ? '—'
                                                : String(row[column.key])}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    )
}
