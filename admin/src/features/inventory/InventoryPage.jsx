import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react'

import {
    RefreshCw,
    Search,
    Package,
    History,
    Layers,
} from 'lucide-react'

import PageHeader from '../../components/common/PageHeader.jsx'
import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import inventoryApi from './inventory.api.js'

import {
    useInventory,
    useInventoryResource,
} from './useInventory.js'

import {
    formatDate,
    formatQuantity,
    getAvailability,
} from './inventory.utils.js'

import InventoryOverview from './InventoryOverview.jsx'
import InventoryHistory from './InventoryHistory.jsx'
import StockOperationForm from './StockOperationForm.jsx'

import './InventoryPage.css'

const TABS = [
    {
        id: 'stock',
        label: 'Stock levels',
        icon: Package,
    },
    {
        id: 'movements',
        label: 'Movements',
        icon: History,
    },
    {
        id: 'reservations',
        label: 'Reservations',
        icon: Layers,
    },
]

function InventoryDetails({
    bookId,
    threshold,
    onClose,
    onChanged,
}) {
    const [editing, setEditing] = useState(false)
    const [historyRevision, setHistoryRevision] = useState(0)
    const [message, setMessage] = useState(null)

    const loader = useCallback(
        (signal) => inventoryApi.detail(bookId, { signal }),
        [bookId],
    )

    const resource = useInventoryResource(loader)
    const book = resource.data

    function handleSuccess(result) {
        setEditing(false)

        setMessage(
            result?.replayed
                ? 'The original stock operation was already recorded.'
                : 'Stock operation recorded successfully.',
        )

        resource.reload()
        setHistoryRevision((current) => current + 1)
        onChanged()
    }

    return (
        <section
            className="inventory-panel inventory-details"
            aria-label="Selected book inventory"
        >
            <div className="inventory-panel-heading">
                <div>
                    <h2>Book inventory details</h2>
                    <p>Book identifier: {bookId}</p>
                </div>

                {!editing && (
                    <Button
                        variant="secondary"
                        onClick={onClose}
                    >
                        Close details
                    </Button>
                )}
            </div>

            {message && (
                <div
                    className="inventory-success"
                    role="status"
                >
                    {message}
                </div>
            )}

            {resource.loading && (
                <FeedbackState
                    type="loading"
                    title="Loading inventory details"
                    compact
                />
            )}

            {resource.error && (
                <FeedbackState
                    type="error"
                    title="Unable to load inventory"
                    description={resource.error}
                    onRetry={resource.reload}
                    compact
                />
            )}

            {book && (
                <>
                    <div className="inventory-book-heading">
                        <h3>{book.title}</h3>

                        <StatusBadge status={book.status} />

                        <StatusBadge
                            status={
                                getAvailability(
                                    book.availableQuantity,
                                    threshold,
                                ) || 'unknown'
                            }
                        />
                    </div>

                    <div className="inventory-detail-balances">
                        {[
                            ['Available', book.availableQuantity],
                            ['Reserved', book.reservedQuantity],
                            ['Total tracked', book.totalTrackedQuantity],
                        ].map(([label, value]) => (
                            <div key={label}>
                                <span>{label}</span>
                                <strong>{formatQuantity(value)}</strong>
                            </div>
                        ))}
                    </div>

                    {!editing && (
                        <div className="inventory-detail-actions">
                            <Button
                                variant="secondary"
                                onClick={resource.reload}
                            >
                                Refresh details
                            </Button>

                            <Button
                                onClick={() => {
                                    setMessage(null)
                                    setEditing(true)
                                }}
                            >
                                Manage stock
                            </Button>
                        </div>
                    )}

                    {editing && (
                        <StockOperationForm
                            book={book}
                            onSuccess={handleSuccess}
                            onClose={() => setEditing(false)}
                        />
                    )}

                    <InventoryHistory
                        mode="movements"
                        bookId={bookId}
                        revision={historyRevision}
                    />
                </>
            )}
        </section>
    )
}

export default function InventoryPage() {
    const inventory = useInventory()

    const {
        filters,
        updateFilters,
        resetFilters,
        overview,
        listing,
        refresh,
    } = inventory

    const [tab, setTab] = useState('stock')
    const [search, setSearch] = useState('')
    const [selectedBook, setSelectedBook] = useState(null)
    const [historyRevision, setHistoryRevision] = useState(0)

    useEffect(() => {
        document.title = 'Inventory | SUE Administration'
    }, [])

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search.trim() !== filters.search) {
                updateFilters({
                    search: search.trim(),
                })
            }
        }, 350)

        return () => clearTimeout(timer)
    }, [search, filters.search, updateFilters])

    function refreshAll() {
        refresh()
        setHistoryRevision((current) => current + 1)
    }

    const columns = useMemo(
        () => [
            {
                key: 'title',
                label: 'Book',
                render: (row) => (
                    <div className="inventory-book-cell">
                        {row.coverImage ? (
                            <img
                                src={row.coverImage}
                                alt=""
                                loading="lazy"
                                onError={(event) => {
                                    event.currentTarget.hidden = true
                                }}
                            />
                        ) : (
                            <div className="inventory-cover-placeholder">
                                <Package size={18} />
                            </div>
                        )}

                        <div>
                            <strong>{row.title}</strong>
                            <span>{row.author || '—'}</span>
                            <small>
                                ISBN: {row.isbn || 'Not assigned'}
                            </small>
                        </div>
                    </div>
                ),
            },
            {
                key: 'categoryName',
                label: 'Category',
                render: (row) => row.categoryName || 'Uncategorized',
            },
            {
                key: 'availableQuantity',
                label: 'Available',
                render: (row) => (
                    <strong>
                        {formatQuantity(row.availableQuantity)}
                    </strong>
                ),
            },
            {
                key: 'reservedQuantity',
                label: 'Reserved',
                render: (row) =>
                    formatQuantity(row.reservedQuantity),
            },
            {
                key: 'totalTrackedQuantity',
                label: 'Total tracked',
                render: (row) =>
                    formatQuantity(row.totalTrackedQuantity),
            },
            {
                key: 'availability',
                label: 'Availability',
                render: (row) => (
                    <StatusBadge status={row.availability} />
                ),
            },
            {
                key: 'status',
                label: 'Publication',
                render: (row) => (
                    <StatusBadge status={row.status} />
                ),
            },
            {
                key: 'updatedAt',
                label: 'Updated',
                render: (row) => formatDate(row.updatedAt),
            },
            {
                key: 'actions',
                label: 'Actions',
                render: (row) => (
                    <Button
                        size="sm"
                        variant="outline"
                        disabled={selectedBook !== null}
                        onClick={() => setSelectedBook(String(row.id))}
                    >
                        View inventory
                    </Button>
                ),
            },
        ],
        [selectedBook],
    )

    const data = listing.data
    const validItems = Array.isArray(data?.items)

    const pagination = data?.pagination

    const responseError =
        data && (!validItems || !pagination)
            ? 'The inventory listing has an invalid response structure.'
            : null

    useEffect(() => {
        if (
            pagination &&
            Number.isInteger(pagination.totalPages) &&
            filters.page > Math.max(1, pagination.totalPages)
        ) {
            updateFilters({
                page: Math.max(1, pagination.totalPages),
            })
        }
    }, [pagination, filters.page, updateFilters])

    return (
        <div className="inventory-page">
            <PageHeader
                eyebrow="Commerce"
                title="Inventory management"
                description="Monitor book stock, record inventory changes and review reservations."
                actions={
                    <Button
                        variant="secondary"
                        icon={RefreshCw}
                        onClick={refreshAll}
                    >
                        Refresh inventory
                    </Button>
                }
            />

            <InventoryOverview resource={overview} />

            <section className="inventory-panel">
                <div className="inventory-panel-heading">
                    <div>
                        <h2>Inventory operations</h2>
                        <p>Manage available stock and inspect its history.</p>
                    </div>

                    <label className="inventory-threshold">
                        Low-stock threshold

                        <select
                            value={filters.lowStockThreshold}
                            onChange={(event) =>
                                updateFilters({
                                    lowStockThreshold:
                                        Number(event.target.value),
                                })
                            }
                        >
                            {[1, 3, 5, 10, 20, 50, 100, 1000].map(
                                (value) => (
                                    <option key={value} value={value}>
                                        {value} units
                                    </option>
                                ),
                            )}
                        </select>
                    </label>
                </div>

                <nav
                    className="inventory-tabs"
                    aria-label="Inventory sections"
                >
                    {TABS.map((item) => {
                        const Icon = item.icon

                        return (
                            <button
                                key={item.id}
                                type="button"
                                className={
                                    tab === item.id
                                        ? 'inventory-tab active'
                                        : 'inventory-tab'
                                }
                                aria-pressed={tab === item.id}
                                onClick={() => setTab(item.id)}
                            >
                                <Icon size={17} />
                                {item.label}
                            </button>
                        )
                    })}
                </nav>

                {tab === 'stock' && (
                    <>
                        <div className="inventory-filters">
                            <label className="inventory-search">
                                Search books

                                <div>
                                    <Search size={17} />

                                    <input
                                        value={search}
                                        maxLength={150}
                                        placeholder="Title, author or ISBN"
                                        onChange={(event) =>
                                            setSearch(event.target.value)
                                        }
                                    />
                                </div>
                            </label>

                            <label>
                                Availability

                                <select
                                    value={filters.availability}
                                    onChange={(event) =>
                                        updateFilters({
                                            availability:
                                                event.target.value,
                                        })
                                    }
                                >
                                    <option value="all">All stock</option>
                                    <option value="in_stock">
                                        Available (including low stock)
                                    </option>
                                    <option value="low_stock">
                                        Low stock
                                    </option>
                                    <option value="out_of_stock">
                                        Out of stock
                                    </option>
                                </select>
                            </label>

                            <label>
                                Publication status

                                <select
                                    value={filters.status}
                                    onChange={(event) =>
                                        updateFilters({
                                            status: event.target.value,
                                        })
                                    }
                                >
                                    <option value="">All statuses</option>
                                    <option value="draft">Draft</option>
                                    <option value="published">
                                        Published
                                    </option>
                                    <option value="archived">
                                        Archived
                                    </option>
                                </select>
                            </label>

                            <label>
                                Sort by

                                <select
                                    value={filters.sort}
                                    onChange={(event) =>
                                        updateFilters({
                                            sort: event.target.value,
                                        })
                                    }
                                >
                                    <option value="stock_asc">
                                        Lowest stock
                                    </option>
                                    <option value="stock_desc">
                                        Highest stock
                                    </option>
                                    <option value="title_asc">
                                        Title A–Z
                                    </option>
                                    <option value="title_desc">
                                        Title Z–A
                                    </option>
                                    <option value="updated">
                                        Recently updated
                                    </option>
                                </select>
                            </label>

                            <Button
                                variant="secondary"
                                onClick={() => {
                                    setSearch('')
                                    resetFilters()
                                }}
                            >
                                Reset
                            </Button>
                        </div>

                        <DataTable
                            columns={columns}
                            rows={validItems ? data.items : []}
                            rowKey="id"
                            loading={listing.loading}
                            error={listing.error || responseError}
                            onRetry={listing.reload}
                            emptyTitle="No inventory records found"
                            emptyDescription="Try changing your inventory filters."
                        />

                        {pagination && !responseError && (
                            <Pagination
                                page={filters.page}
                                pageSize={filters.limit}
                                totalItems={pagination.total}
                                onPageChange={(page) =>
                                    updateFilters({ page })
                                }
                                onPageSizeChange={(limit) =>
                                    updateFilters({ limit, page: 1 })
                                }
                                disabled={listing.loading}
                            />
                        )}
                    </>
                )}

                {tab !== 'stock' && (
                    <InventoryHistory
                        key={tab}
                        mode={tab}
                        revision={historyRevision}
                    />
                )}
            </section>

            {selectedBook !== null && (
                <InventoryDetails
                    key={selectedBook}
                    bookId={selectedBook}
                    threshold={filters.lowStockThreshold}
                    onClose={() => setSelectedBook(null)}
                    onChanged={refreshAll}
                />
            )}
        </div>
    )
}
