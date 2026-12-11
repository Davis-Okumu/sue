import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    BookOpen,
    Plus,
    RefreshCw,
    ArrowLeft,
    Eye,
    Pencil,
    Star,
} from 'lucide-react'

import Button from '../../components/common/Button.jsx'
import PageHeader from '../../components/common/PageHeader.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import booksApi from './books.api.js'
import useBooks from './useBooks.js'
import BookFilters from './BookFilters.jsx'
import BookForm from './BookForm.jsx'
import BookDetails from './BookDetails.jsx'

import {
    formatPrice,
    errorMessage,
    safeImageUrl,
} from './books.utils.js'

import './BooksPage.css'

function BookThumbnail({ book }) {
    const [failed, setFailed] = useState(false)
    const source = safeImageUrl(book.coverImage)

    return (
        <div className="books-thumbnail">
            {source && !failed ? (
                <img
                    src={source}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                />
            ) : (
                <BookOpen size={19} aria-hidden="true" />
            )}
        </div>
    )
}

export function BooksPage() {
    const data = useBooks()

    const [mode, setMode] = useState('list')
    const [selected, setSelected] = useState(null)
    const [detailLoading, setDetailLoading] = useState(false)
    const [detailError, setDetailError] = useState(null)
    const [detailRequest, setDetailRequest] = useState(null)

    const [confirmation, setConfirmation] = useState(null)
    const [mutationBusy, setMutationBusy] = useState(false)
    const [notice, setNotice] = useState(null)

    const requestRef = useRef(null)
    const generation = useRef(0)
    const mutationLock = useRef(false)

    useEffect(() => {
        document.title = 'Books Management | SUE Administration'

        return () => {
            generation.current += 1
            requestRef.current?.abort()
        }
    }, [])

    function cancelDetail() {
        generation.current += 1
        requestRef.current?.abort()
        requestRef.current = null
    }

    function backToList() {
        if (mutationLock.current) return

        cancelDetail()
        setMode('list')
        setSelected(null)
        setDetailError(null)
        setDetailLoading(false)
        setDetailRequest(null)
    }

    async function openBook(id, nextMode = 'details') {
        cancelDetail()

        const current = generation.current
        const controller = new AbortController()
        requestRef.current = controller

        setMode(nextMode)
        setSelected(null)
        setDetailLoading(true)
        setDetailError(null)
        setDetailRequest({ id, mode: nextMode })

        try {
            const book = await booksApi.get(id, controller.signal)

            if (current !== generation.current) return

            setSelected(book)
        } catch (error) {
            if (
                current !== generation.current
                || controller.signal.aborted
            ) return

            setDetailError(error)
        } finally {
            if (current === generation.current) {
                setDetailLoading(false)
            }
        }
    }

    function createBook() {
        cancelDetail()
        setSelected(null)
        setDetailError(null)
        setDetailLoading(false)
        setNotice(null)
        setMode('create')
    }

    async function saveBook(body) {
        if (mutationLock.current) {
            throw new Error('Another operation is in progress.')
        }

        mutationLock.current = true
        setMutationBusy(true)

        try {
            const book = mode === 'create'
                ? await booksApi.create(body)
                : await booksApi.update(selected.id, body)

            setNotice({
                type: 'success',
                message: mode === 'create'
                    ? 'Draft book created successfully.'
                    : 'Book changes saved successfully.',
            })

            setSelected(book)
            setMode('details')
            data.refresh()
        } finally {
            mutationLock.current = false
            setMutationBusy(false)
        }
    }

    function requestStatus(book, status) {
        setConfirmation({
            type: 'status',
            book,
            status,
        })
    }

    function requestFeatured(book) {
        setConfirmation({
            type: 'featured',
            book,
            isFeatured: !book.isFeatured,
        })
    }

    async function confirmMutation() {
        if (!confirmation || mutationLock.current) return

        mutationLock.current = true
        setMutationBusy(true)

        try {
            const book = confirmation.type === 'status'
                ? await booksApi.changeStatus(
                    confirmation.book.id,
                    confirmation.status,
                )
                : await booksApi.changeFeatured(
                    confirmation.book.id,
                    confirmation.isFeatured,
                )

            setSelected((current) => (
                current?.id === book.id ? book : current
            ))

            setNotice({
                type: 'success',
                message: confirmation.type === 'status'
                    ? 'Publication status updated.'
                    : 'Featured status updated.',
            })

            data.refresh()
            setConfirmation(null)
        } finally {
            mutationLock.current = false
            setMutationBusy(false)
        }
    }

    function changeSort(sort) {
        const mapping = {
            title: ['title_asc', 'title_desc'],
            price: ['price_asc', 'price_desc'],
            stockQuantity: ['stock_asc', 'stock_desc'],
        }

        const options = mapping[sort.key]

        if (!options) return

        data.applyFilters({
            ...data.filters,
            sort: sort.direction === 'desc'
                ? options[1]
                : options[0],
        })
    }

    const sortMapping = {
        title_asc: { key: 'title', direction: 'asc' },
        title_desc: { key: 'title', direction: 'desc' },
        price_asc: { key: 'price', direction: 'asc' },
        price_desc: { key: 'price', direction: 'desc' },
        stock_asc: { key: 'stockQuantity', direction: 'asc' },
        stock_desc: { key: 'stockQuantity', direction: 'desc' },
    }

    const columns = [
        {
            key: 'title',
            label: 'Book',
            sortable: true,
            render: (book) => (
                <div className="books-table-title">
                    <BookThumbnail
                        key={`${book.id}-${book.coverImage}`}
                        book={book}
                    />

                    <div className="books-table-title-text">
                        <button
                            type="button"
                            className="books-title-button"
                            onClick={() => openBook(book.id)}
                        >
                            {book.title}
                        </button>

                        <span>{book.author}</span>

                        {book.isbn && (
                            <small>ISBN: {book.isbn}</small>
                        )}
                    </div>
                </div>
            ),
        },
        {
            key: 'categoryName',
            label: 'Category',
            render: (book) => (
                <div className="books-category-cell">
                    <span>{book.categoryName || 'Uncategorized'}</span>

                    {book.categoryActive === false && (
                        <small>Inactive category</small>
                    )}
                </div>
            ),
        },
        {
            key: 'price',
            label: 'Price',
            sortable: true,
            render: (book) => (
                <div className="books-price-cell">
                    <strong>{formatPrice(book.price, book.currency)}</strong>

                    {book.compareAtPrice != null
                        && Number(book.compareAtPrice) > Number(book.price)
                        && (
                            <del>
                                {formatPrice(
                                    book.compareAtPrice,
                                    book.currency,
                                )}
                            </del>
                        )}
                </div>
            ),
        },
        {
            key: 'stockQuantity',
            label: 'Stock',
            sortable: true,
            render: (book) => (
                <div className="books-stock-cell">
                    <strong>{book.stockQuantity}</strong>

                    <StatusBadge status={
                        book.inStock ? 'in_stock' : 'out_of_stock'
                    } />
                </div>
            ),
        },
        {
            key: 'status',
            label: 'Status',
            render: (book) => (
                <div className="books-category-cell">
                    <StatusBadge status={book.status} />

                    {book.status === 'published'
                        && book.categoryActive === false
                        && <small>Hidden from storefront</small>}
                </div>
            ),
        },
        {
            key: 'isFeatured',
            label: 'Featured',
            render: (book) => (
                <button
                    type="button"
                    className={`books-feature-button ${
                        book.isFeatured ? 'is-featured' : ''
                    }`}
                    disabled={mutationBusy}
                    aria-label={`${
                        book.isFeatured ? 'Unfeature' : 'Feature'
                    } ${book.title}`}
                    aria-pressed={book.isFeatured}
                    onClick={() => requestFeatured(book)}
                >
                    <Star
                        size={17}
                        fill={book.isFeatured ? 'currentColor' : 'none'}
                        aria-hidden="true"
                    />
                    {book.isFeatured ? 'Yes' : 'No'}
                </button>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (book) => (
                <div className="books-row-actions">
                    <button
                        type="button"
                        title="View book"
                        aria-label={`View ${book.title}`}
                        onClick={() => openBook(book.id)}
                    >
                        <Eye size={17} />
                    </button>

                    <button
                        type="button"
                        title="Edit book"
                        aria-label={`Edit ${book.title}`}
                        onClick={() => openBook(book.id, 'edit')}
                    >
                        <Pencil size={16} />
                    </button>
                </div>
            ),
        },
    ]

    const title = {
        list: 'Books management',
        create: 'Add a new book',
        edit: 'Edit book',
        details: 'Book details',
    }[mode]

    const descriptions = {
        list: 'Manage your book catalogue, prices and publication.',
        create: 'Add a new draft to your book catalogue.',
        edit: 'Update catalogue and merchandising information.',
        details: 'Review book information, stock and publication.',
    }

    return (
        <div className="books-page">
            <PageHeader
                title={title}
                description={descriptions[mode]}
                actions={
                    mode === 'list' ? (
                        <div className="books-page-actions">
                            <Button
                                variant="secondary"
                                icon={RefreshCw}
                                disabled={data.loading || mutationBusy}
                                onClick={() => {
                                    data.refresh()
                                    data.refreshCategories()
                                }}
                            >
                                Refresh
                            </Button>

                            <Button
                                icon={Plus}
                                disabled={mutationBusy}
                                onClick={createBook}
                            >
                                Add book
                            </Button>
                        </div>
                    ) : (
                        <Button
                            variant="secondary"
                            icon={ArrowLeft}
                            disabled={mutationBusy}
                            onClick={backToList}
                        >
                            Back to books
                        </Button>
                    )
                }
            />

            {notice && (
                <div className="books-notice" role="status">
                    <span>{notice.message}</span>

                    <button
                        type="button"
                        aria-label="Dismiss notification"
                        onClick={() => setNotice(null)}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {data.categoriesError && (
                <div className="books-category-warning" role="alert">
                    <span>
                        Category selection is unavailable.
                        {' '}{errorMessage(data.categoriesError)}
                    </span>

                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={data.refreshCategories}
                    >
                        Retry categories
                    </Button>
                </div>
            )}

            {mode === 'list' && (
                <>
                    <BookFilters
                        key={JSON.stringify(data.filters)}
                        filters={data.filters}
                        categories={data.categories}
                        categoriesLoading={data.categoriesLoading}
                        categoriesError={data.categoriesError}
                        onApply={data.applyFilters}
                    />

                    <section className="books-table-panel">
                        <div className="books-table-heading">
                            <div>
                                <h2>Book catalogue</h2>
                                <p>
                                    {data.loading
                                        ? 'Loading catalogue...'
                                        : data.error
                                            ? 'Catalogue unavailable'
                                            : `${data.total.toLocaleString('en-KE')} matching books`}
                                </p>
                            </div>
                        </div>

                        <DataTable
                            columns={columns}
                            rows={data.items}
                            rowKey="id"
                            loading={data.loading}
                            error={data.error
                                ? errorMessage(data.error)
                                : null}
                            onRetry={data.refresh}
                            emptyTitle="No books found"
                            emptyDescription="Add a book or change the selected filters."
                            sort={sortMapping[data.filters.sort]}
                            onSort={changeSort}
                            caption="Book catalogue"
                        />

                        {!data.loading && !data.error && data.total > 0 && (
                            <Pagination
                                page={data.page}
                                pageSize={data.limit}
                                totalItems={Math.min(
                                    data.total,
                                    10001 * data.limit,
                                )}
                                pageSizeOptions={[10, 25, 50, 100]}
                                onPageChange={data.changePage}
                                onPageSizeChange={data.changeLimit}
                                disabled={mutationBusy}
                            />
                        )}

                        {data.total > 10001 * data.limit && (
                            <p className="books-pagination-warning">
                                Refine the filters to access records beyond
                                the supported pagination range.
                            </p>
                        )}
                    </section>
                </>
            )}

            {mode !== 'list' && detailLoading && (
                <FeedbackState
                    type="loading"
                    title="Loading book"
                    description="Retrieving the latest catalogue information."
                />
            )}

            {mode !== 'list' && detailError && (
                <FeedbackState
                    type="error"
                    title="Unable to load book"
                    description={errorMessage(detailError)}
                    onRetry={() => {
                        if (detailRequest) {
                            openBook(detailRequest.id, detailRequest.mode)
                        }
                    }}
                />
            )}

            {!detailLoading && !detailError && (
                <>
                    {(mode === 'create'
                        || (mode === 'edit' && selected)) && (
                        <BookForm
                            key={mode === 'create' ? 'new' : selected.id}
                            book={mode === 'edit' ? selected : null}
                            categories={data.categories}
                            categoriesLoading={data.categoriesLoading}
                            categoriesError={data.categoriesError}
                            onSave={saveBook}
                            onCancel={backToList}
                        />
                    )}

                    {mode === 'details' && selected && (
                        <BookDetails
                            book={selected}
                            busy={mutationBusy}
                            onEdit={() => setMode('edit')}
                            onStatus={requestStatus}
                            onFeatured={requestFeatured}
                        />
                    )}
                </>
            )}

            <ConfirmDialog
                open={Boolean(confirmation)}
                title={confirmation?.type === 'status'
                    ? 'Change publication status'
                    : 'Change featured status'}
                description={confirmation?.type === 'status'
                    ? `Change "${confirmation.book.title}" to ${confirmation.status}?`
                    : confirmation
                        ? `${confirmation.isFeatured ? 'Feature' : 'Unfeature'} "${confirmation.book.title}"?`
                        : ''}
                confirmLabel="Confirm change"
                cancelLabel="Cancel"
                danger={confirmation?.status === 'archived'}
                busy={mutationBusy}
                onConfirm={confirmMutation}
                onClose={() => {
                    if (!mutationLock.current) {
                        setConfirmation(null)
                    }
                }}
            />
        </div>
    )
}

export default BooksPage