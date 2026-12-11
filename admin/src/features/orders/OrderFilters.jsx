import { useState } from 'react'
import { Search, RotateCcw } from 'lucide-react'

import Button from '../../components/common/Button.jsx'

import {
    DEFAULT_ORDER_FILTERS,
    ORDER_STATUSES,
    ORDER_PAYMENT_STATUSES,
    ORDER_SORT_OPTIONS,
    formatLabel,
    validateOrderFilters,
} from './orders.utils.js'

import './OrderFilters.css'

export default function OrderFilters({
    filters,
    onApply,
    onReset,
}) {
    const [draft, setDraft] = useState({
        ...filters,
    })

    const [errors, setErrors] = useState({})

    function change(field, value) {
        setDraft((previous) => ({
            ...previous,
            [field]: value,
        }))

        setErrors((previous) => ({
            ...previous,
            [field]: undefined,
        }))
    }

    function submit(event) {
        event.preventDefault()

        const nextErrors = validateOrderFilters(draft)

        setErrors(nextErrors)

        if (Object.keys(nextErrors).length) {
            return
        }

        const {
            page: _page,
            limit: _limit,
            ...values
        } = draft

        onApply(values)
    }

    function reset() {
        setDraft({ ...DEFAULT_ORDER_FILTERS })
        setErrors({})
        onReset()
    }

    function errorMessage(field) {
        return errors[field] ? (
            <span
                id={`orders-error-${field}`}
                className="orders-filter-error"
            >
                {errors[field]}
            </span>
        ) : null
    }

    return (
        <form
            className="orders-filters"
            onSubmit={submit}
        >
            <div className="orders-filter-grid">
                <label className="orders-filter-search">
                    <span>Search orders</span>

                    <input
                        type="search"
                        value={draft.search}
                        maxLength={200}
                        placeholder="Order number, name, email or phone"
                        onChange={(event) =>
                            change('search', event.target.value)
                        }
                        aria-invalid={Boolean(errors.search)}
                        aria-describedby={
                            errors.search
                                ? 'orders-error-search'
                                : undefined
                        }
                    />

                    {errorMessage('search')}
                </label>

                <label>
                    <span>Order status</span>

                    <select
                        value={draft.status}
                        onChange={(event) =>
                            change('status', event.target.value)
                        }
                    >
                        <option value="">All statuses</option>

                        {ORDER_STATUSES.map((status) => (
                            <option key={status} value={status}>
                                {formatLabel(status)}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    <span>Payment status</span>

                    <select
                        value={draft.paymentStatus}
                        onChange={(event) =>
                            change('paymentStatus', event.target.value)
                        }
                    >
                        <option value="">All payment statuses</option>

                        {ORDER_PAYMENT_STATUSES.map((status) => (
                            <option key={status} value={status}>
                                {formatLabel(status)}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    <span>Customer ID</span>

                    <input
                        value={draft.customerId}
                        inputMode="numeric"
                        maxLength={20}
                        placeholder="Any customer"
                        onChange={(event) =>
                            change('customerId', event.target.value)
                        }
                        aria-invalid={Boolean(errors.customerId)}
                        aria-describedby={
                            errors.customerId
                                ? 'orders-error-customerId'
                                : undefined
                        }
                    />

                    {errorMessage('customerId')}
                </label>

                <label>
                    <span>Created from</span>

                    <input
                        type="date"
                        value={draft.createdFrom}
                        onChange={(event) =>
                            change('createdFrom', event.target.value)
                        }
                    />

                    {errorMessage('createdFrom')}
                </label>

                <label>
                    <span>Created to</span>

                    <input
                        type="date"
                        value={draft.createdTo}
                        min={draft.createdFrom || undefined}
                        onChange={(event) =>
                            change('createdTo', event.target.value)
                        }
                        aria-invalid={Boolean(errors.createdTo)}
                        aria-describedby={
                            errors.createdTo
                                ? 'orders-error-createdTo'
                                : undefined
                        }
                    />

                    {errorMessage('createdTo')}
                </label>

                <label>
                    <span>Sort by</span>

                    <select
                        value={draft.sort}
                        onChange={(event) =>
                            change('sort', event.target.value)
                        }
                    >
                        {ORDER_SORT_OPTIONS.map((option) => (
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

            <div className="orders-filter-actions">
                <Button
                    type="submit"
                    icon={Search}
                >
                    Apply filters
                </Button>

                <Button
                    variant="secondary"
                    icon={RotateCcw}
                    onClick={reset}
                >
                    Reset
                </Button>
            </div>
        </form>
    )
}
