import { useState } from 'react'

import {
    Search,
    RotateCcw,
} from 'lucide-react'

import Button from '../../components/common/Button.jsx'

import {
    DEFAULT_PAYMENT_FILTERS,
    PAYMENT_STATUSES,
    PAYMENT_METHODS,
    PAYMENT_TARGET_TYPES,
    PAYMENT_SORT_OPTIONS,
    formatPaymentLabel,
} from './payments.utils.js'

import './PaymentFilters.css'

function FilterField({ label, error, children }) {
    return (
        <label className="payment-filter-field">
            <span>{label}</span>
            {children}
            {error && (
                <small className="payment-filter-error">
                    {error}
                </small>
            )}
        </label>
    )
}

export default function PaymentFilters({
    filters,
    refundsOnly,
    onApply,
}) {
    const [draft, setDraft] = useState({ ...filters })
    const [errors, setErrors] = useState({})

    function update(field, value) {
        setDraft((current) => ({
            ...current,
            [field]: value,
        }))

        setErrors((current) => ({
            ...current,
            [field]: undefined,
        }))
    }

    function submit(event) {
        event.preventDefault()

        const next = {
            ...draft,
            search: draft.search.trim(),
            customerId: draft.customerId.trim(),
            currency: draft.currency.trim().toUpperCase(),
        }

        setErrors(onApply(next))
    }

    function reset() {
        const next = { ...DEFAULT_PAYMENT_FILTERS }

        setDraft(next)
        setErrors({})
        onApply(next)
    }

    return (
        <form
            className="payment-filters"
            onSubmit={submit}
            noValidate
        >
            <div className="payment-filters-grid">
                <FilterField
                    label="Search payments"
                    error={errors.search}
                >
                    <input
                        type="search"
                        value={draft.search}
                        maxLength={200}
                        placeholder="Reference, customer or email"
                        onChange={(event) =>
                            update('search', event.target.value)
                        }
                    />
                </FilterField>

                <FilterField
                    label="Payment status"
                    error={errors.status}
                >
                    <select
                        disabled={refundsOnly}
                        value={refundsOnly
                            ? 'refunded'
                            : draft.status}
                        onChange={(event) =>
                            update('status', event.target.value)
                        }
                    >
                        <option value="">All statuses</option>

                        {PAYMENT_STATUSES.map((status) => (
                            <option key={status} value={status}>
                                {formatPaymentLabel(status)}
                            </option>
                        ))}
                    </select>
                </FilterField>

                <FilterField
                    label="Payment method"
                    error={errors.method}
                >
                    <select
                        value={draft.method}
                        onChange={(event) =>
                            update('method', event.target.value)
                        }
                    >
                        <option value="">All methods</option>

                        {PAYMENT_METHODS.map((method) => (
                            <option key={method} value={method}>
                                {formatPaymentLabel(method)}
                            </option>
                        ))}
                    </select>
                </FilterField>

                <FilterField
                    label="Payment target"
                    error={errors.targetType}
                >
                    <select
                        value={draft.targetType}
                        onChange={(event) =>
                            update('targetType', event.target.value)
                        }
                    >
                        <option value="">All targets</option>

                        {PAYMENT_TARGET_TYPES.map((type) => (
                            <option key={type} value={type}>
                                {formatPaymentLabel(type)}
                            </option>
                        ))}
                    </select>
                </FilterField>

                <FilterField
                    label="Environment"
                    error={errors.environment}
                >
                    <select
                        value={draft.environment}
                        onChange={(event) =>
                            update('environment', event.target.value)
                        }
                    >
                        <option value="all">All records</option>
                        <option value="test">Sandbox</option>
                        <option value="live">Live records</option>
                    </select>
                </FilterField>

                <FilterField
                    label="Currency"
                    error={errors.currency}
                >
                    <input
                        value={draft.currency}
                        maxLength={3}
                        placeholder="KES"
                        onChange={(event) =>
                            update(
                                'currency',
                                event.target.value.toUpperCase(),
                            )
                        }
                    />
                </FilterField>

                <FilterField
                    label="Customer ID"
                    error={errors.customerId}
                >
                    <input
                        inputMode="numeric"
                        maxLength={20}
                        value={draft.customerId}
                        placeholder="Customer identifier"
                        onChange={(event) =>
                            update('customerId', event.target.value)
                        }
                    />
                </FilterField>

                <FilterField
                    label="Created from"
                    error={errors.createdFrom}
                >
                    <input
                        type="date"
                        min="1000-01-01"
                        max="9999-12-30"
                        value={draft.createdFrom}
                        onChange={(event) =>
                            update('createdFrom', event.target.value)
                        }
                    />
                </FilterField>

                <FilterField
                    label="Created to"
                    error={errors.createdTo}
                >
                    <input
                        type="date"
                        min="1000-01-01"
                        max="9999-12-30"
                        value={draft.createdTo}
                        onChange={(event) =>
                            update('createdTo', event.target.value)
                        }
                    />
                </FilterField>

                <FilterField
                    label="Sort by"
                    error={errors.sort}
                >
                    <select
                        value={draft.sort}
                        onChange={(event) =>
                            update('sort', event.target.value)
                        }
                    >
                        {PAYMENT_SORT_OPTIONS.map((option) => (
                            <option
                                key={option.value}
                                value={option.value}
                            >
                                {option.label}
                            </option>
                        ))}
                    </select>
                </FilterField>
            </div>

            <div className="payment-filter-actions">
                <Button
                    type="submit"
                    icon={Search}
                >
                    Apply filters
                </Button>

                <Button
                    type="button"
                    variant="secondary"
                    icon={RotateCcw}
                    onClick={reset}
                >
                    Reset filters
                </Button>
            </div>
        </form>
    )
}