import {
    useCallback,
    useEffect,
    useState,
} from 'react'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import DataTable from '../../components/tables/DataTable.jsx'

import inventoryApi from './inventory.api.js'
import { useInventoryResource } from './useInventory.js'

import {
    MOVEMENT_TYPES,
    RESERVATION_STATUSES,
    formatDate,
    formatLabel,
    formatQuantity,
} from './inventory.utils.js'

import './InventoryHistory.css'

const movementColumns = [
    {
        key: 'id',
        label: 'Movement',
        render: (row) => `#${row.id}`,
    },
    {
        key: 'bookId',
        label: 'Book ID',
    },
    {
        key: 'movementType',
        label: 'Type',
        render: (row) => formatLabel(row.movementType),
    },
    {
        key: 'quantityDelta',
        label: 'Change',
        render: (row) => (
            <span
                className={
                    row.quantityDelta < 0
                        ? 'inventory-delta-negative'
                        : 'inventory-delta-positive'
                }
            >
                {row.quantityDelta > 0 ? '+' : ''}
                {formatQuantity(row.quantityDelta)}
            </span>
        ),
    },
    {
        key: 'stockBefore',
        label: 'Before',
        render: (row) => formatQuantity(row.stockBefore),
    },
    {
        key: 'stockAfter',
        label: 'After',
        render: (row) => formatQuantity(row.stockAfter),
    },
    {
        key: 'source',
        label: 'Source',
        render: (row) => formatLabel(row.source),
    },
    {
        key: 'reference',
        label: 'Reference',
    },
    {
        key: 'reason',
        label: 'Reason',
        render: (row) => (
            <span className="inventory-history-reason">
                {row.reason || '—'}
            </span>
        ),
    },
    {
        key: 'createdAt',
        label: 'Recorded',
        render: (row) => formatDate(row.createdAt),
    },
]

const reservationColumns = [
    {
        key: 'id',
        label: 'Reservation',
        render: (row) => `#${row.id}`,
    },
    {
        key: 'bookTitle',
        label: 'Book',
    },
    {
        key: 'orderNumber',
        label: 'Order',
    },
    {
        key: 'quantity',
        label: 'Quantity',
        render: (row) => formatQuantity(row.quantity),
    },
    {
        key: 'status',
        label: 'Status',
        render: (row) => (
            <StatusBadge status={row.status} />
        ),
    },
    {
        key: 'reservedAt',
        label: 'Reserved',
        render: (row) => formatDate(row.reservedAt),
    },
    {
        key: 'expiresAt',
        label: 'Expires',
        render: (row) => formatDate(row.expiresAt),
    },
    {
        key: 'committedAt',
        label: 'Committed',
        render: (row) => formatDate(row.committedAt),
    },
    {
        key: 'releasedAt',
        label: 'Released',
        render: (row) => formatDate(row.releasedAt),
    },
    {
        key: 'releaseReason',
        label: 'Release reason',
        render: (row) => formatLabel(row.releaseReason),
    },
]

export default function InventoryHistory({
    mode = 'movements',
    bookId = '',
    revision = 0,
}) {
    const reservations = mode === 'reservations'

    const [filter, setFilter] = useState(
        reservations ? 'reserved' : '',
    )

    const [cursor, setCursor] = useState(null)
    const [previous, setPrevious] = useState([])

    const loader = useCallback(
        (signal) => {
            const query = {
                limit: 25,
                beforeId: cursor,
            }

            if (reservations) {
                return inventoryApi.reservations(
                    {
                        ...query,
                        bookId,
                        status: filter || 'reserved',
                    },
                    { signal },
                )
            }

            if (filter) {
                query.movementType = filter
            }

            return bookId
                ? inventoryApi.bookMovements(
                    bookId,
                    query,
                    { signal },
                )
                : inventoryApi.movements(query, { signal })
        },
        [reservations, bookId, filter, cursor, revision],
    )

    const resource = useInventoryResource(loader)

    useEffect(() => {
        setCursor(null)
        setPrevious([])
    }, [revision, bookId])

    function changeFilter(value) {
        setFilter(value)
        setCursor(null)
        setPrevious([])
    }

    function nextPage() {
        const next = resource.data?.nextCursor

        if (!resource.data?.hasMore || !next) return

        setPrevious((current) => [...current, cursor])
        setCursor(next)
    }

    function previousPage() {
        if (!previous.length) return

        setCursor(previous.at(-1))
        setPrevious((current) => current.slice(0, -1))
    }

    const validItems = Array.isArray(resource.data?.items)

    const responseError =
        resource.data && !validItems
            ? 'The history response has an invalid structure.'
            : null

    return (
        <section className="inventory-history">
            <div className="inventory-history-toolbar">
                <div>
                    <h3>
                        {reservations
                            ? 'Inventory reservations'
                            : 'Stock movement history'}
                    </h3>

                    <p>
                        {reservations
                            ? 'Read-only order reservation records.'
                            : 'Recorded changes to available inventory.'}
                    </p>
                </div>

                <div className="inventory-history-controls">
                    <label>
                        {reservations ? 'Status' : 'Movement type'}

                        <select
                            value={filter}
                            onChange={(event) =>
                                changeFilter(event.target.value)
                            }
                        >
                            {!reservations && (
                                <option value="">All movements</option>
                            )}

                            {(reservations
                                ? RESERVATION_STATUSES
                                : MOVEMENT_TYPES
                            ).map((value) => (
                                <option key={value} value={value}>
                                    {formatLabel(value)}
                                </option>
                            ))}
                        </select>
                    </label>

                    <Button
                        variant="secondary"
                        onClick={resource.reload}
                        disabled={resource.loading}
                    >
                        Refresh
                    </Button>
                </div>
            </div>

            <DataTable
                columns={
                    reservations
                        ? reservationColumns
                        : movementColumns
                }
                rows={validItems ? resource.data.items : []}
                rowKey="id"
                loading={resource.loading}
                error={resource.error || responseError}
                onRetry={resource.reload}
                emptyTitle="No records found"
                emptyDescription="No matching inventory records were returned."
            />

            <div className="inventory-history-pagination">
                <span>Page {previous.length + 1}</span>

                <Button
                    variant="secondary"
                    size="sm"
                    disabled={!previous.length || resource.loading}
                    onClick={previousPage}
                >
                    Previous
                </Button>

                <Button
                    variant="secondary"
                    size="sm"
                    disabled={
                        resource.loading ||
                        !resource.data?.hasMore ||
                        !resource.data?.nextCursor
                    }
                    onClick={nextPage}
                >
                    Next
                </Button>
            </div>
        </section>
    )
}
