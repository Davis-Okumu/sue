import { useState } from 'react';

import './MarketingDirectory.css';

export default function MarketingDirectory({
    title,
    description,
    request,
    columns,
    filters,
    onFiltersChange,
    onCreate,
    onSelect,
    createLabel = 'Create new',
    canManage = false,
}) {
    const [search, setSearch] = useState(filters.search ?? '');

    const data = request.data;
    const rows = data?.items ?? data?.templates ?? data?.segments;
    const pagination = data?.pagination;

    return (
        <section className="marketing-directory">
            <header className="marketing-directory__header">
                <div>
                    <h2>{title}</h2>
                    <p>{description}</p>
                </div>

                {canManage && (
                    <button type="button" onClick={onCreate}>
                        {createLabel}
                    </button>
                )}
            </header>

            <form
                className="marketing-directory__toolbar"
                onSubmit={event => {
                    event.preventDefault();

                    onFiltersChange({
                        ...filters,
                        search: search.trim(),
                        page: 1,
                    });
                }}
            >
                <input
                    aria-label="Search records"
                    placeholder="Search..."
                    maxLength={100}
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                />

                <button type="submit">Search</button>

                <button
                    type="button"
                    onClick={() => {
                        setSearch('');
                        onFiltersChange({
                            ...filters,
                            search: '',
                            page: 1,
                        });
                    }}
                >
                    Clear
                </button>

                <button type="button" onClick={request.reload}>
                    Refresh
                </button>
            </form>

            {request.loading && <p role="status">Loading records...</p>}

            {request.error && (
                <p role="alert">{request.error}</p>
            )}

            {!request.loading && !request.error && data
                && !Array.isArray(rows) && (
                    <p role="alert">
                        Unrecognized directory response.
                    </p>
                )}

            {Array.isArray(rows) && (
                <>
                    <div className="marketing-directory__table">
                        <table>
                            <thead>
                                <tr>
                                    {columns.map(column => (
                                        <th key={column.key}>
                                            {column.label}
                                        </th>
                                    ))}
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows.map(row => (
                                    <tr key={row.id}>
                                        {columns.map(column => (
                                            <td key={column.key}>
                                                {column.render
                                                    ? column.render(row)
                                                    : row[column.key] ?? '—'}
                                            </td>
                                        ))}

                                        <td>
                                            <button
                                                type="button"
                                                onClick={() => onSelect(row.id)}
                                            >
                                                View
                                            </button>
                                        </td>
                                    </tr>
                                ))}

                                {rows.length === 0 && (
                                    <tr>
                                        <td colSpan={columns.length + 1}>
                                            No matching records.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="marketing-directory__pagination">
                        <button
                            type="button"
                            disabled={filters.page <= 1}
                            onClick={() => onFiltersChange({
                                ...filters,
                                page: filters.page - 1,
                            })}
                        >
                            Previous
                        </button>

                        <span>Page {filters.page}</span>

                        <button
                            type="button"
                            disabled={
                                pagination?.hasNext !== true
                                && !(Number(pagination?.totalPages)
                                    > filters.page)
                            }
                            onClick={() => onFiltersChange({
                                ...filters,
                                page: filters.page + 1,
                            })}
                        >
                            Next
                        </button>
                    </div>
                </>
            )}
        </section>
    );
}