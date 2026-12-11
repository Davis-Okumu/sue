import { useState } from 'react'
import Button from '../../components/common/Button.jsx'
import {
    COUPON_STATUSES,
    DEFAULT_FILTERS,
    titleCase,
} from './coupons.utils.js'
import './CouponFilters.css'

export default function CouponFilters({ value, onChange }) {
    const [search, setSearch] = useState(value.search)

    function update(key, nextValue) {
        onChange({
            ...value,
            [key]: nextValue,
            page: 1,
        })
    }

    return (
        <form
            className="coupon-filters"
            onSubmit={(event) => {
                event.preventDefault()
                update('search', search.trim())
            }}
        >
            <label>
                Search
                <input
                    value={search}
                    placeholder="Code or description"
                    onChange={(event) => setSearch(event.target.value)}
                />
            </label>

            <label>
                Status
                <select
                    value={value.status}
                    onChange={(event) => update('status', event.target.value)}
                >
                    <option value="all">All statuses</option>
                    {COUPON_STATUSES.map((status) => (
                        <option key={status} value={status}>
                            {titleCase(status)}
                        </option>
                    ))}
                </select>
            </label>

            <label>
                Discount type
                <select
                    value={value.discountType}
                    onChange={(event) => update('discountType', event.target.value)}
                >
                    <option value="">All types</option>
                    <option value="percentage">Percentage</option>
                    <option value="fixed">Fixed amount</option>
                </select>
            </label>

            <label>
                Sort by
                <select
                    value={value.sort}
                    onChange={(event) => update('sort', event.target.value)}
                >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="code_asc">Coupon code</option>
                    <option value="most_used">Most used</option>
                    <option value="expiry">Expiration date</option>
                </select>
            </label>

            <div className="coupon-filter-actions">
                <Button type="submit">Search</Button>

                <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                        setSearch('')
                        onChange({ ...DEFAULT_FILTERS })
                    }}
                >
                    Reset
                </Button>
            </div>
        </form>
    )
}