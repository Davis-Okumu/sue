import { useState } from 'react'
import { Search, RotateCcw } from 'lucide-react'

import Button from '../../components/common/Button.jsx'

import {
    CUSTOMER_SORTS,
    DEFAULT_CUSTOMER_FILTERS,
} from './customers.validation.js'

import './CustomerFilters.css'

export default function CustomerFilters({
    filters,
    onApply,
    onReset,
}) {
    const [draft, setDraft] = useState(filters)

    function update(field, value) {
        setDraft((previous) => ({
            ...previous,
            [field]: value,
        }))
    }

    function submit(event) {
        event.preventDefault()

        onApply({
            ...draft,
            search: draft.search.trim(),
        })
    }

    function reset() {
        setDraft({ ...DEFAULT_CUSTOMER_FILTERS })
        onReset()
    }

    return (
        <form className="customer-filters" onSubmit={submit}>
            <label className="customer-search-field">
                <span>Search customers</span>

                <div className="customer-search-input">
                    <Search size={17} aria-hidden="true" />

                    <input
                        type="search"
                        value={draft.search}
                        maxLength={200}
                        placeholder="Name, email or phone"
                        onChange={(event) => update('search', event.target.value)}
                    />
                </div>
            </label>

            <label>
                <span>Account status</span>

                <select
                    value={draft.status}
                    onChange={(event) => update('status', event.target.value)}
                >
                    <option value="">All statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="inactive">Inactive</option>
                </select>
            </label>

            <label>
                <span>Email verification</span>

                <select
                    value={draft.emailVerified}
                    onChange={(event) => update('emailVerified', event.target.value)}
                >
                    <option value="">All customers</option>
                    <option value="true">Verified</option>
                    <option value="false">Unverified</option>
                </select>
            </label>

            <label>
                <span>Sort by</span>

                <select
                    value={draft.sort}
                    onChange={(event) => update('sort', event.target.value)}
                >
                    {CUSTOMER_SORTS.map(([value, label]) => (
                        <option key={value} value={value}>
                            {label}
                        </option>
                    ))}
                </select>
            </label>

            <div className="customer-filter-actions">
                <Button type="submit" icon={Search}>
                    Apply filters
                </Button>

                <Button
                    type="button"
                    variant="outline"
                    icon={RotateCcw}
                    onClick={reset}
                >
                    Reset
                </Button>
            </div>
        </form>
    )
}