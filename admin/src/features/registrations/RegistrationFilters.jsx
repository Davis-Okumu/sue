import { useState } from 'react'

import Button from '../../components/common/Button.jsx'

import registrationsApi from './registrations.api.js'

import {
    DEFAULT_FILTERS,
    REGISTRATION_STATUSES,
    PAYMENT_STATUSES,
    REGISTRATION_SORTS,
    buildRegistrationQuery,
} from './registrations.validation.js'

import {
    formatLabel,
    errorMessage,
} from './registrations.utils.js'

import { useRegistrationResource } from './useRegistrations.js'

import './RegistrationFilters.css'

export default function RegistrationFilters({
    filters,
    onApply,
    disabled,
}) {
    const [draft, setDraft] = useState(filters)
    const [error, setError] = useState('')
    const [programPage, setProgramPage] = useState(1)

    const programs = useRegistrationResource(
        `program-options:${programPage}`,
        (signal) => registrationsApi.programs(programPage, signal),
    )

    function update(key, value) {
        setDraft((current) => ({ ...current, [key]: value }))
        setError('')
    }

    function submit(event) {
        event.preventDefault()

        try {
            const next = {
                ...draft,
                search: draft.search.trim(),
                programId: draft.programId.trim(),
                customerId: draft.customerId.trim(),
                page: 1,
                limit: filters.limit,
            }

            buildRegistrationQuery(next)
            setError('')
            onApply(next)
        } catch (failure) {
            setError(errorMessage(failure))
        }
    }

    return (
        <form className="reg-filters" onSubmit={submit}>
            <fieldset disabled={disabled}>
                <label>
                    Search
                    <input
                        value={draft.search}
                        maxLength={150}
                        placeholder="Name, email, program or registration"
                        onChange={(event) => update('search', event.target.value)}
                    />
                </label>

                <label>
                    Program ID
                    <input
                        value={draft.programId}
                        inputMode="numeric"
                        maxLength={20}
                        placeholder="All programs"
                        onChange={(event) => update('programId', event.target.value)}
                    />
                </label>

                <label>
                    Customer ID
                    <input
                        value={draft.customerId}
                        inputMode="numeric"
                        maxLength={20}
                        placeholder="All customers"
                        onChange={(event) => update('customerId', event.target.value)}
                    />
                </label>

                <label>
                    Registration status
                    <select
                        value={draft.status}
                        onChange={(event) => update('status', event.target.value)}
                    >
                        <option value="">All statuses</option>
                        {REGISTRATION_STATUSES.map((status) => (
                            <option key={status} value={status}>
                                {formatLabel(status)}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    Payment status
                    <select
                        value={draft.paymentStatus}
                        onChange={(event) => update('paymentStatus', event.target.value)}
                    >
                        <option value="">All payment statuses</option>
                        {PAYMENT_STATUSES.map((status) => (
                            <option key={status} value={status}>
                                {formatLabel(status)}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    Sort by
                    <select
                        value={draft.sort}
                        onChange={(event) => update('sort', event.target.value)}
                    >
                        {REGISTRATION_SORTS.map((sort) => (
                            <option key={sort} value={sort}>
                                {formatLabel(sort)}
                            </option>
                        ))}
                    </select>
                </label>

                <div className="reg-program-picker">
                    <label>
                        Browse programs
                        <select
                            value=""
                            disabled={programs.loading}
                            onChange={(event) => {
                                if (event.target.value) {
                                    update('programId', event.target.value)
                                }
                            }}
                        >
                            <option value="">Choose a program</option>
                            {(programs.data?.items ?? []).map((program) => (
                                <option key={program.id} value={program.id}>
                                    {program.title} (#{program.id})
                                </option>
                            ))}
                        </select>
                    </label>

                    <div className="reg-inline-actions">
                        <Button
                            size="sm"
                            variant="outline"
                            disabled={programPage === 1 || programs.loading}
                            onClick={() => setProgramPage((page) => page - 1)}
                        >
                            Previous
                        </Button>

                        <span>Page {programPage}</span>

                        <Button
                            size="sm"
                            variant="outline"
                            disabled={
                                programs.loading ||
                                !programs.data?.pagination?.hasNextPage
                            }
                            onClick={() => setProgramPage((page) => page + 1)}
                        >
                            Next
                        </Button>
                    </div>

                    {programs.error && (
                        <div role="alert">
                            {errorMessage(programs.error)}
                            {' '}
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={programs.refresh}
                            >
                                Retry
                            </Button>
                        </div>
                    )}
                </div>
            </fieldset>

            {error && <p role="alert" className="reg-error">{error}</p>}

            <div className="reg-inline-actions">
                <Button type="submit" disabled={disabled}>
                    Apply filters
                </Button>

                <Button
                    variant="outline"
                    disabled={disabled}
                    onClick={() => {
                        const next = {
                            ...DEFAULT_FILTERS,
                            limit: filters.limit,
                        }

                        setDraft(next)
                        setError('')
                        onApply(next)
                    }}
                >
                    Reset filters
                </Button>
            </div>
        </form>
    )
}
