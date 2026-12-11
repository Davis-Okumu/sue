import { useEffect, useState } from 'react'

import Button from '../../components/common/Button.jsx'
import PageHeader from '../../components/common/PageHeader.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'

import FeedbackState from '../../components/feedback/FeedbackState.jsx'

import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import ProgramsOverview from './ProgramsOverview.jsx'
import ProgramFilters from './ProgramFilters.jsx'
import ProgramForm from './ProgramForm.jsx'
import ProgramDetails from './ProgramDetails.jsx'

import {
    usePrograms,
    useProgramsOverview,
    useProgram,
} from './usePrograms.js'

import {
    DEFAULT_FILTERS,
    count,
    errorMessage,
    formatDate,
    label,
    money,
} from './programs.utils.js'

import './ProgramsPage.css'

export default function ProgramsPage() {
    const [filters, setFilters] = useState({ ...DEFAULT_FILTERS })
    const [view, setView] = useState('directory')
    const [selectedId, setSelectedId] = useState(null)
    const [notice, setNotice] = useState('')
    const [detailRevision, setDetailRevision] = useState(0)

    const overview = useProgramsOverview()
    const directory = usePrograms(filters)
    const detail = useProgram(selectedId)

    const total = directory.data?.pagination?.total ?? 0
    const totalPages = directory.data?.pagination?.totalPages

    useEffect(() => {
        if (
            Number.isSafeInteger(totalPages) &&
            filters.page > Math.max(1, totalPages)
        ) {
            setFilters(previous => ({
                ...previous,
                page: Math.max(1, totalPages),
            }))
        }
    }, [totalPages, filters.page])

    function refreshDirectory() {
        overview.refresh()
        directory.refresh()
    }

    function refreshDetail() {
        detail.refresh()
        setDetailRevision(previous => previous + 1)
    }

    function openProgram(id) {
        setNotice('')
        setSelectedId(String(id))
        setView('details')
    }

    function backToDirectory() {
        setSelectedId(null)
        setView('directory')
        refreshDirectory()
    }

    function saved(program) {
        setNotice('Program saved successfully.')
        setSelectedId(String(program.id))
        setView('details')
        refreshDirectory()
        refreshDetail()
    }

    function changed() {
        setNotice('Program configuration updated successfully.')
        refreshDirectory()
        refreshDetail()
    }

    function uncertain() {
        setNotice(
            'A program operation could not be confirmed. Verify the latest record before retrying.'
        )

        refreshDirectory()
    }

    function cancelForm() {
        if (view === 'edit') {
            setView('details')
            refreshDetail()
        } else {
            backToDirectory()
        }
    }

    const columns = [
        {
            key: 'title',
            label: 'Program',
            render: row => (
                <div className="program-table-title">
                    <button
                        type="button"
                        className="program-table-link"
                        onClick={() => openProgram(row.id)}
                    >
                        {row.title}
                    </button>

                    <small>{row.category || 'Uncategorized'}</small>

                    {row.facilitator && (
                        <small>{row.facilitator}</small>
                    )}

                    {row.isFeatured && (
                        <span className="program-featured-label">
                            Featured
                        </span>
                    )}
                </div>
            ),
        },
        {
            key: 'status',
            label: 'Status',
            render: row => <StatusBadge status={row.status} />,
        },
        {
            key: 'deliveryFormat',
            label: 'Format',
            render: row => label(row.deliveryFormat),
        },
        {
            key: 'price',
            label: 'Fee',
            render: row => money(row.priceDecimal, row.currency),
        },
        {
            key: 'capacity',
            label: 'Capacity',
            render: row => (
                <div className="program-table-capacity">
                    <strong>
                        {count(row.occupiedSlots)} / {
                            row.capacity === null
                                ? 'Unlimited'
                                : count(row.capacity)
                        }
                    </strong>

                    <small>
                        {count(row.registrations?.total)} total registrations
                    </small>
                </div>
            ),
        },
        {
            key: 'registrationOpen',
            label: 'Registration',
            render: row => (
                <div className="program-table-registration">
                    <StatusBadge
                        status={row.registrationOpen ? 'active' : 'inactive'}
                        label={row.registrationOpen ? 'Open' : 'Closed'}
                    />

                    {row.registrationEnabled && !row.registrationOpen && (
                        <small>Enabled but unavailable</small>
                    )}
                </div>
            ),
        },
        {
            key: 'startAt',
            label: 'Start date (EAT)',
            render: row => formatDate(row.startAt),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: row => (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openProgram(row.id)}
                >
                    View
                </Button>
            ),
        },
    ]

    return (
        <div className="programs-page">
            <PageHeader
                eyebrow="Programs"
                title="Mental Health Programs"
                description="Manage program information, scheduling, publication and registration availability."
                actions={view === 'directory' ? (
                    <div className="programs-page-actions">
                        <Button
                            variant="outline"
                            onClick={refreshDirectory}
                        >
                            Refresh
                        </Button>

                        <Button onClick={() => {
                            setNotice('')
                            setSelectedId(null)
                            setView('create')
                        }}>
                            Create program
                        </Button>
                    </div>
                ) : null}
            />

            {notice && (
                <div className="programs-page-notice" role="status">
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

            {view === 'directory' && (
                <>
                    <ProgramsOverview resource={overview} />

                    <ProgramFilters
                        filters={filters}
                        onChange={setFilters}
                        disabled={false}
                    />

                    <section className="programs-directory">
                        <header className="programs-directory-header">
                            <div>
                                <h2>All programs</h2>
                                <p>
                                    {directory.loading || directory.error
                                        ? 'Program directory'
                                        : `${count(total)} matching programs`}
                                </p>
                            </div>
                        </header>

                        <DataTable
                            columns={columns}
                            rows={directory.data?.items ?? []}
                            loading={directory.loading}
                            error={directory.error
                                ? errorMessage(directory.error)
                                : null}
                            onRetry={directory.refresh}
                            emptyTitle="No programs found"
                            emptyDescription="Create a program or change your filters."
                            caption="Mental health programs directory"
                        />

                        {!directory.loading && !directory.error && (
                            <Pagination
                                page={filters.page}
                                pageSize={filters.limit}
                                totalItems={total}
                                onPageChange={page => setFilters(previous => ({
                                    ...previous,
                                    page,
                                }))}
                                onPageSizeChange={limit => setFilters(previous => ({
                                    ...previous,
                                    limit,
                                    page: 1,
                                }))}
                            />
                        )}
                    </section>
                </>
            )}

            {view === 'create' && (
                <ProgramForm
                    key="create-program"
                    onCancel={cancelForm}
                    onSaved={saved}
                    onUncertain={uncertain}
                />
            )}

            {['details', 'edit'].includes(view) && (
                <>
                    {detail.loading && (
                        <FeedbackState
                            type="loading"
                            title="Loading program"
                        />
                    )}

                    {detail.error && (
                        <FeedbackState
                            type="error"
                            title="Unable to load program"
                            description={errorMessage(detail.error)}
                            onRetry={refreshDetail}
                            action={
                                <Button
                                    variant="outline"
                                    onClick={backToDirectory}
                                >
                                    Back to programs
                                </Button>
                            }
                        />
                    )}

                    {!detail.loading && !detail.error && detail.data && (
                        view === 'edit' ? (
                            <ProgramForm
                                key={`edit-${selectedId}-${detailRevision}`}
                                program={detail.data}
                                onCancel={cancelForm}
                                onSaved={saved}
                                onUncertain={uncertain}
                            />
                        ) : (
                            <ProgramDetails
                                key={`details-${selectedId}-${detailRevision}`}
                                program={detail.data}
                                onBack={backToDirectory}
                                onEdit={() => setView('edit')}
                                onChanged={changed}
                                onUncertain={uncertain}
                                onRefresh={refreshDetail}
                            />
                        )
                    )}
                </>
            )}
        </div>
    )
}
