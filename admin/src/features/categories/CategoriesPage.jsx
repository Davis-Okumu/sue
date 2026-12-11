import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Plus,
    RefreshCw,
    ArrowLeft,
    Eye,
    Pencil,
    Trash2,
} from 'lucide-react'

import Button from '../../components/common/Button.jsx'
import PageHeader from '../../components/common/PageHeader.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'
import FeedbackState from '../../components/feedback/FeedbackState.jsx'
import ConfirmDialog from '../../components/feedback/ConfirmDialog.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import categoriesApi from './categories.api.js'
import useCategories from './useCategories.js'
import CategoryForm from './CategoryForm.jsx'

import CategoryDetails, {
    CategoryImage,
} from './CategoryDetails.jsx'

import {
    DEFAULT_FILTERS,
    CATEGORY_SORTS,
    categoryError,
} from './categories.validation.js'

import './CategoriesPage.css'

function CategoryFilters({ filters, onApply }) {
    const [draft, setDraft] = useState({ ...filters })

    function change(key, value) {
        setDraft((current) => ({
            ...current,
            [key]: value,
        }))
    }

    function submit(event) {
        event.preventDefault()
        onApply(draft)
    }

    function reset() {
        setDraft({ ...DEFAULT_FILTERS })
        onApply({ ...DEFAULT_FILTERS })
    }

    return (
        <form
            className="categories-filters"
            onSubmit={submit}
        >
            <div className="categories-filter-grid">
                <label className="categories-filter-field">
                    <span>Search categories</span>

                    <input
                        type="search"
                        maxLength={180}
                        value={draft.search}
                        placeholder="Category name or slug"
                        onChange={(event) => change(
                            'search',
                            event.target.value,
                        )}
                    />
                </label>

                <label className="categories-filter-field">
                    <span>Status</span>

                    <select
                        value={draft.isActive}
                        onChange={(event) => change(
                            'isActive',
                            event.target.value,
                        )}
                    >
                        <option value="">All statuses</option>
                        <option value="true">Active</option>
                        <option value="false">Inactive</option>
                    </select>
                </label>

                <label className="categories-filter-field">
                    <span>Sort by</span>

                    <select
                        value={draft.sort}
                        onChange={(event) => change(
                            'sort',
                            event.target.value,
                        )}
                    >
                        {CATEGORY_SORTS.map((option) => (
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

            <div className="categories-filter-actions">
                <Button variant="secondary" onClick={reset}>
                    Reset filters
                </Button>

                <Button type="submit">
                    Apply filters
                </Button>
            </div>
        </form>
    )
}

export function CategoriesPage() {
    const data = useCategories()

    const [mode, setMode] = useState('list')
    const [selected, setSelected] = useState(null)
    const [detailLoading, setDetailLoading] = useState(false)
    const [detailError, setDetailError] = useState(null)
    const [detailRequest, setDetailRequest] = useState(null)

    const [confirmation, setConfirmation] = useState(null)
    const [busy, setBusy] = useState(false)
    const [notice, setNotice] = useState(null)

    const requestRef = useRef(null)
    const generation = useRef(0)
    const mutationLock = useRef(false)

    useEffect(() => {
        document.title = 'Categories Management | SUE Administration'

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
        setDetailLoading(false)
        setDetailError(null)
        setDetailRequest(null)
    }

    async function openCategory(id, nextMode = 'details') {
        if (mutationLock.current) return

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
            const category = await categoriesApi.get(
                id,
                controller.signal,
            )

            if (current !== generation.current) return

            setSelected(category)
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

    function createCategory() {
        if (mutationLock.current) return

        cancelDetail()

        setSelected(null)
        setDetailError(null)
        setDetailLoading(false)
        setNotice(null)
        setMode('create')
    }

    async function saveCategory(body) {
        if (mutationLock.current) {
            throw new Error('Another operation is in progress.')
        }

        mutationLock.current = true
        setBusy(true)

        try {
            const creating = mode === 'create'

            const category = creating
                ? await categoriesApi.create(body)
                : await categoriesApi.update(selected.id, body)

            setSelected(category)
            setMode('details')

            setNotice(
                creating
                    ? 'Category created successfully.'
                    : 'Category updated successfully.',
            )

            data.refresh()
        } finally {
            mutationLock.current = false
            setBusy(false)
        }
    }

    function requestStatus(category) {
        if (mutationLock.current) return

        setConfirmation({
            type: 'status',
            category,
            isActive: !category.isActive,
        })
    }

    function requestDelete(category) {
        if (
            mutationLock.current
            || category.bookCount !== 0
        ) return

        setConfirmation({
            type: 'delete',
            category,
        })
    }

    async function confirmMutation() {
        if (!confirmation || mutationLock.current) return

        mutationLock.current = true
        setBusy(true)

        try {
            const id = confirmation.category.id

            if (confirmation.type === 'delete') {
                // The backend rechecks references within
                // its own deletion transaction.
                await categoriesApi.remove(id)

                if (selected?.id === id) {
                    cancelDetail()
                    setSelected(null)
                    setMode('list')
                    setDetailError(null)
                    setDetailLoading(false)
                    setDetailRequest(null)
                }

                setNotice('Category deleted successfully.')
            } else {
                const category = await categoriesApi.changeStatus(
                    id,
                    confirmation.isActive,
                )

                setSelected((current) => (
                    current?.id === category.id
                        ? category
                        : current
                ))

                setNotice(
                    category.isActive
                        ? 'Category activated successfully.'
                        : 'Category deactivated successfully.',
                )
            }

            setConfirmation(null)
            data.refresh()
        } finally {
            mutationLock.current = false
            setBusy(false)
        }
    }

    function changeSort(sort) {
        if (sort.key === 'name') {
            data.applyFilters({
                ...data.filters,
                sort: sort.direction === 'desc'
                    ? 'name_desc'
                    : 'name_asc',
            })
        }
    }

    const sortMapping = {
        name_asc: {
            key: 'name',
            direction: 'asc',
        },
        name_desc: {
            key: 'name',
            direction: 'desc',
        },
    }

    const columns = [
        {
            key: 'name',
            label: 'Category',
            sortable: true,
            render: (category) => (
                <div className="categories-name-cell">
                    <CategoryImage
                        key={`${category.id}-${category.imageUrl}`}
                        category={category}
                    />

                    <div className="categories-name-content">
                        <button
                            type="button"
                            className="categories-name-button"
                            disabled={busy}
                            onClick={() => openCategory(category.id)}
                        >
                            {category.name}
                        </button>

                        <small>{category.slug}</small>
                    </div>
                </div>
            ),
        },
        {
            key: 'description',
            label: 'Description',
            render: (category) => (
                <span
                    className="categories-description-cell"
                    title={category.description || undefined}
                >
                    {category.description || 'No description'}
                </span>
            ),
        },
        {
            key: 'bookCount',
            label: 'Total books',
            align: 'center',
        },
        {
            key: 'publishedBookCount',
            label: 'Published books',
            align: 'center',
        },
        {
            key: 'sortOrder',
            label: 'Display order',
            align: 'center',
        },
        {
            key: 'isActive',
            label: 'Status',
            render: (category) => (
                <StatusBadge status={
                    category.isActive ? 'active' : 'inactive'
                } />
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (category) => (
                <div className="categories-row-actions">
                    <button
                        type="button"
                        title="View category"
                        aria-label={`View ${category.name}`}
                        disabled={busy}
                        onClick={() => openCategory(category.id)}
                    >
                        <Eye size={17} />
                    </button>

                    <button
                        type="button"
                        title="Edit category"
                        aria-label={`Edit ${category.name}`}
                        disabled={busy}
                        onClick={() => openCategory(
                            category.id,
                            'edit',
                        )}
                    >
                        <Pencil size={16} />
                    </button>

                    <button
                        type="button"
                        className="categories-status-action"
                        disabled={busy}
                        onClick={() => requestStatus(category)}
                    >
                        {category.isActive
                            ? 'Deactivate'
                            : 'Activate'}
                    </button>

                    <button
                        type="button"
                        className="categories-delete-action"
                        disabled={busy || category.bookCount !== 0}
                        title={
                            category.bookCount === 0
                                ? 'Delete category'
                                : 'Category contains books'
                        }
                        aria-label={`Delete ${category.name}`}
                        onClick={() => requestDelete(category)}
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            ),
        },
    ]

    const titles = {
        list: 'Categories management',
        create: 'Add category',
        edit: 'Edit category',
        details: 'Category details',
    }

    const descriptions = {
        list: 'Organize your book catalogue and storefront categories.',
        create: 'Create a new category for your books.',
        edit: 'Update category information and display settings.',
        details: 'Review category information and associated books.',
    }

    function confirmationDescription() {
        if (!confirmation) return ''

        const category = confirmation.category

        if (confirmation.type === 'delete') {
            return `Permanently delete "${category.name}"? This action cannot be undone.`
        }

        if (confirmation.isActive) {
            return `Activate "${category.name}"? Published books in this category may become visible on the storefront.`
        }

        return `Deactivate "${category.name}"? Published books assigned to this category may be hidden from the storefront.`
    }

    return (
        <div className="categories-page">
            <PageHeader
                title={titles[mode]}
                description={descriptions[mode]}
                actions={
                    mode === 'list' ? (
                        <div className="categories-page-actions">
                            <Button
                                variant="secondary"
                                icon={RefreshCw}
                                disabled={data.loading || busy}
                                onClick={data.refresh}
                            >
                                Refresh
                            </Button>

                            <Button
                                icon={Plus}
                                disabled={busy}
                                onClick={createCategory}
                            >
                                Add category
                            </Button>
                        </div>
                    ) : (
                        <Button
                            variant="secondary"
                            icon={ArrowLeft}
                            disabled={busy}
                            onClick={backToList}
                        >
                            Back to categories
                        </Button>
                    )
                }
            />

            {notice && (
                <div className="categories-notice" role="status">
                    <span>{notice}</span>

                    <button
                        type="button"
                        onClick={() => setNotice(null)}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {mode === 'list' && (
                <>
                    <CategoryFilters
                        key={JSON.stringify(data.filters)}
                        filters={data.filters}
                        onApply={data.applyFilters}
                    />

                    <section className="categories-table-panel">
                        <div className="categories-table-heading">
                            <h2>Book categories</h2>

                            <p>
                                {data.loading
                                    ? 'Loading categories...'
                                    : data.error
                                        ? 'Categories unavailable'
                                        : `${data.total.toLocaleString('en-KE')} matching categories`}
                            </p>
                        </div>

                        <DataTable
                            columns={columns}
                            rows={data.items}
                            rowKey="id"
                            loading={data.loading}
                            error={data.error
                                ? categoryError(data.error)
                                : null}
                            onRetry={data.refresh}
                            emptyTitle="No categories found"
                            emptyDescription="Create a category or change your filters."
                            sort={sortMapping[data.filters.sort]}
                            onSort={changeSort}
                            caption="Book categories"
                        />

                        {!data.loading
                            && !data.error
                            && data.total > 0
                            && (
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
                                    disabled={busy}
                                />
                            )}

                        {data.total > 10001 * data.limit && (
                            <p className="categories-pagination-warning">
                                Refine your filters to access additional records.
                            </p>
                        )}
                    </section>
                </>
            )}

            {mode !== 'list' && detailLoading && (
                <FeedbackState
                    type="loading"
                    title="Loading category"
                    description="Retrieving category information."
                />
            )}

            {mode !== 'list' && detailError && (
                <FeedbackState
                    type="error"
                    title="Unable to load category"
                    description={categoryError(detailError)}
                    onRetry={() => {
                        if (detailRequest) {
                            openCategory(
                                detailRequest.id,
                                detailRequest.mode,
                            )
                        }
                    }}
                />
            )}

            {!detailLoading && !detailError && (
                <>
                    {(mode === 'create'
                        || (mode === 'edit' && selected))
                        && (
                            <CategoryForm
                                key={mode === 'create'
                                    ? 'new'
                                    : selected.id}
                                category={mode === 'edit'
                                    ? selected
                                    : null}
                                onSave={saveCategory}
                                onCancel={backToList}
                            />
                        )}

                    {mode === 'details' && selected && (
                        <CategoryDetails
                            category={selected}
                            busy={busy}
                            onEdit={() => setMode('edit')}
                            onStatus={requestStatus}
                            onDelete={requestDelete}
                        />
                    )}
                </>
            )}

            <ConfirmDialog
                open={Boolean(confirmation)}
                title={
                    confirmation?.type === 'delete'
                        ? 'Delete category'
                        : confirmation?.isActive
                            ? 'Activate category'
                            : 'Deactivate category'
                }
                description={confirmationDescription()}
                confirmLabel={
                    confirmation?.type === 'delete'
                        ? 'Delete permanently'
                        : 'Confirm change'
                }
                cancelLabel="Cancel"
                danger={
                    confirmation?.type === 'delete'
                    || confirmation?.isActive === false
                }
                busy={busy}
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

export default CategoriesPage