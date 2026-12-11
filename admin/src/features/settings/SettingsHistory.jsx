import { useState } from 'react'

import Button from '../../components/common/Button.jsx'
import DataTable from '../../components/tables/DataTable.jsx'
import Pagination from '../../components/tables/Pagination.jsx'

import {
    EDITABLE_SECTIONS,
    SETTINGS_LABELS,
} from './settings.constants.js'

import { formatSettingsDate } from './settings.validation.js'
import { useSettingsHistory } from './useSettings.js'

import './SettingsHistory.css'

function displayValue(value) {
    if (value === null || value === undefined) {
        return 'Not configured'
    }

    if (value === '') return 'Empty'

    return typeof value === 'object'
        ? JSON.stringify(value)
        : String(value)
}

function HistoryDetails({ record, onClose }) {
    const previous = record.previousValues ?? {}
    const current = record.values ?? {}

    const keys = [...new Set([
        ...Object.keys(previous),
        ...Object.keys(current),
    ])]

    const changes = keys.filter(
        (key) =>
            JSON.stringify(previous[key]) !==
            JSON.stringify(current[key]),
    )

    return (
        <section className="settings-panel settings-history-details">
            <div className="settings-history-heading">
                <h2>Configuration change #{record.id}</h2>

                <Button variant="outline" onClick={onClose}>
                    Close details
                </Button>
            </div>

            <dl>
                <dt>Section</dt>
                <dd>{SETTINGS_LABELS[record.section]}</dd>

                <dt>Revision</dt>
                <dd>
                    {record.previousRevision} to {record.revision}
                </dd>

                <dt>Administrator ID</dt>
                <dd>{record.changedByAdminId ?? 'Unavailable'}</dd>

                <dt>Recorded at</dt>
                <dd>{formatSettingsDate(record.createdAt)}</dd>

                <dt>Reason</dt>
                <dd>{record.reason}</dd>
            </dl>

            <h3>Changed fields</h3>

            {changes.length === 0 ? (
                <p>No field differences recorded.</p>
            ) : (
                <div className="settings-history-differences">
                    {changes.map((key) => (
                        <article key={key}>
                            <h4>{key}</h4>

                            <div>
                                <section>
                                    <small>Previous value</small>
                                    <p>{displayValue(previous[key])}</p>
                                </section>

                                <section>
                                    <small>New value</small>
                                    <p>{displayValue(current[key])}</p>
                                </section>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <p className="settings-muted">
                Historical records are read-only. Restoring a previous
                value requires a new validated configuration update.
            </p>
        </section>
    )
}

export default function SettingsHistory() {
    const [filters, setFilters] = useState({
        section: '',
        page: 1,
        limit: 25,
    })

    const [selected, setSelected] = useState(null)

    const request = useSettingsHistory(filters)

    function changeFilters(changes) {
        setSelected(null)

        setFilters((current) => ({
            ...current,
            ...changes,
        }))
    }

    const columns = [
        {
            key: 'section',
            label: 'Section',
            render: (row) =>
                SETTINGS_LABELS[row.section] || row.section,
        },
        {
            key: 'revision',
            label: 'Revision',
            render: (row) =>
                `${row.previousRevision} to ${row.revision}`,
        },
        {
            key: 'changedByAdminId',
            label: 'Administrator',
        },
        {
            key: 'reason',
            label: 'Reason',
            render: (row) => (
                <span className="settings-history-reason">
                    {row.reason}
                </span>
            ),
        },
        {
            key: 'createdAt',
            label: 'Date',
            render: (row) => formatSettingsDate(row.createdAt),
        },
        {
            key: 'actions',
            label: 'Actions',
            render: (row) => (
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelected(row)}
                >
                    View
                </Button>
            ),
        },
    ]

    return (
        <div className="settings-history">
            <section className="settings-panel">
                <h2>Configuration change history</h2>

                <p className="settings-muted">
                    Review saved configuration revisions,
                    administrator identifiers and change reasons.
                </p>

                <div className="settings-history-toolbar">
                    <div className="settings-field">
                        <label htmlFor="settings-history-section">
                            Configuration section
                        </label>

                        <select
                            id="settings-history-section"
                            value={filters.section}
                            onChange={(event) =>
                                changeFilters({
                                    section: event.target.value,
                                    page: 1,
                                })
                            }
                        >
                            <option value="">All sections</option>

                            {EDITABLE_SECTIONS.map((section) => (
                                <option key={section} value={section}>
                                    {SETTINGS_LABELS[section]}
                                </option>
                            ))}
                        </select>
                    </div>

                    <Button
                        variant="outline"
                        onClick={() => {
                            setSelected(null)
                            request.reload()
                        }}
                        disabled={request.loading}
                    >
                        Refresh history
                    </Button>
                </div>
            </section>

            <DataTable
                columns={columns}
                rows={request.data?.items ?? []}
                loading={request.loading}
                error={request.error}
                onRetry={request.reload}
                emptyTitle="No configuration changes"
                emptyDescription="Saved revisions will appear here."
                caption="Website configuration history"
            />

            {request.data && (
                <Pagination
                    page={filters.page}
                    pageSize={filters.limit}
                    totalItems={request.data.pagination.total}
                    onPageChange={(page) =>
                        changeFilters({ page })
                    }
                    onPageSizeChange={(limit) =>
                        changeFilters({ limit: Number(limit), page: 1 })
                    }
                />
            )}

            {selected && (
                <HistoryDetails
                    record={selected}
                    onClose={() => setSelected(null)}
                />
            )}
        </div>
    )
}
