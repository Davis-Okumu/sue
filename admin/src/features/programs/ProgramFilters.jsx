import { useEffect, useState } from 'react'

import Button from '../../components/common/Button.jsx'

import {
    PROGRAM_STATUSES,
    DELIVERY_FORMATS,
    PROGRAM_SORTS,
} from './programs.validation.js'

import {
    DEFAULT_FILTERS,
    label,
} from './programs.utils.js'

import './ProgramFilters.css'

export default function ProgramFilters({ filters, onChange, disabled }) {
    const [draft, setDraft] = useState(filters)

    useEffect(() => {
        setDraft(filters)
    }, [filters])

    function change(field, value) {
        setDraft(previous => ({
            ...previous,
            [field]: value,
        }))
    }

    function submit(event) {
        event.preventDefault()

        onChange({
            ...draft,
            search: draft.search.trim(),
            category: draft.category.trim(),
            page: 1,
        })
    }

    function reset() {
        const next = {
            ...DEFAULT_FILTERS,
            limit: filters.limit,
        }

        setDraft(next)
        onChange(next)
    }

    const selects = [
        ['status', 'Status', PROGRAM_STATUSES],
        ['deliveryFormat', 'Delivery format', DELIVERY_FORMATS],
        ['featured', 'Featured', ['true', 'false']],
        ['registrationOpen', 'Registration setting', ['true', 'false']],
        ['sort', 'Sort by', PROGRAM_SORTS],
    ]

    return (
        <form
            className="program-filters"
            onSubmit={submit}
        >
            <div className="program-filters-grid">
                <label className="program-filters-search">
                    <span>Search programs</span>

                    <input
                        type="search"
                        value={draft.search}
                        maxLength={200}
                        disabled={disabled}
                        placeholder="Title, facilitator, category..."
                        onChange={event => change('search', event.target.value)}
                    />
                </label>

                <label>
                    <span>Category</span>

                    <input
                        value={draft.category}
                        maxLength={150}
                        disabled={disabled}
                        placeholder="Exact category name"
                        onChange={event => change('category', event.target.value)}
                    />
                </label>

                {selects.map(([field, title, options]) => (
                    <label key={field}>
                        <span>{title}</span>

                        <select
                            value={draft[field]}
                            disabled={disabled}
                            onChange={event => change(field, event.target.value)}
                        >
                            {field !== 'sort' && (
                                <option value="">All</option>
                            )}

                            {options.map(value => (
                                <option key={value} value={value}>
                                    {value === 'true'
                                        ? 'Enabled'
                                        : value === 'false'
                                            ? 'Disabled'
                                            : label(value)}
                                </option>
                            ))}
                        </select>
                    </label>
                ))}
            </div>

            <div className="program-filters-actions">
                <Button type="submit" disabled={disabled}>
                    Apply filters
                </Button>

                <Button
                    variant="outline"
                    onClick={reset}
                    disabled={disabled}
                >
                    Reset
                </Button>
            </div>
        </form>
    )
}
