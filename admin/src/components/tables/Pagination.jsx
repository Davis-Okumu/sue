import {
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
} from 'lucide-react'

import './Pagination.css'

function positiveInteger(value, fallback) {
    const parsed = Number(value)

    return Number.isSafeInteger(parsed) && parsed > 0
        ? parsed
        : fallback
}

export default function Pagination({
    page = 1,
    pageSize = 25,
    totalItems = 0,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [10, 25, 50, 100],
    disabled = false,
}) {
    const size = positiveInteger(pageSize, 25)

    const parsedTotal = Number(totalItems)

    const total =
        Number.isSafeInteger(parsedTotal) && parsedTotal >= 0
            ? parsedTotal
            : 0

    const pageCount = Math.max(1, Math.ceil(total / size))

    const current = Math.min(
        positiveInteger(page, 1),
        pageCount,
    )

    const first = total === 0
        ? 0
        : (current - 1) * size + 1

    const last = Math.min(current * size, total)

    const options = [...new Set([
        ...pageSizeOptions.filter(
            (value) =>
                Number.isSafeInteger(value) && value > 0,
        ),
        size,
    ])].sort((a, b) => a - b)

    const canNavigate =
        !disabled &&
        typeof onPageChange === 'function'

    function goTo(target) {
        if (
            canNavigate &&
            target >= 1 &&
            target <= pageCount &&
            target !== Number(page)
        ) {
            onPageChange(target)
        }
    }

    return (
        <div className="sue-pagination">
            <div className="sue-pagination-summary">
                Showing {first.toLocaleString()}–
                {last.toLocaleString()} of{' '}
                {total.toLocaleString()} records
            </div>

            <div className="sue-pagination-controls">
                {onPageSizeChange && (
                    <label className="sue-page-size">
                        Rows per page

                        <select
                            value={size}
                            disabled={disabled}
                            onChange={(event) =>
                                onPageSizeChange(
                                    Number(event.target.value),
                                )
                            }
                        >
                            {options.map((option) => (
                                <option
                                    key={option}
                                    value={option}
                                >
                                    {option}
                                </option>
                            ))}
                        </select>
                    </label>
                )}

                <nav
                    className="sue-pagination-buttons"
                    aria-label="Table pagination"
                >
                    <button
                        type="button"
                        aria-label="First page"
                        disabled={!canNavigate || current === 1}
                        onClick={() => goTo(1)}
                    >
                        <ChevronsLeft size={17} />
                    </button>

                    <button
                        type="button"
                        aria-label="Previous page"
                        disabled={!canNavigate || current === 1}
                        onClick={() => goTo(current - 1)}
                    >
                        <ChevronLeft size={17} />
                    </button>

                    <span aria-current="page">
                        {current} / {pageCount}
                    </span>

                    <button
                        type="button"
                        aria-label="Next page"
                        disabled={
                            !canNavigate ||
                            current === pageCount
                        }
                        onClick={() => goTo(current + 1)}
                    >
                        <ChevronRight size={17} />
                    </button>

                    <button
                        type="button"
                        aria-label="Last page"
                        disabled={
                            !canNavigate ||
                            Number(page) === pageCount
                        }
                        onClick={() => goTo(pageCount)}
                    >
                        <ChevronsRight size={17} />
                    </button>
                </nav>
            </div>
        </div>
    )
}
