import { useState } from 'react'

import Button from '../../components/common/Button.jsx'
import {
    BOOK_STATUSES,
    BOOK_SORTS,
    DEFAULT_FILTERS,
} from './books.utils.js'
import { validateFilters } from './books.validation.js'

import './BookFilters.css'

export default function BookFilters({
    filters,
    categories,
    categoriesLoading,
    categoriesError,
    onApply,
}) {
    const [draft, setDraft] = useState({ ...filters })
    const [errors, setErrors] = useState({})

    function change(key, value) {
        setDraft((current) => ({
            ...current,
            [key]: value,
        }))

        setErrors((current) => ({
            ...current,
            [key]: undefined,
        }))
    }

    function submit(event) {
        event.preventDefault()

        const nextErrors = validateFilters(draft)
        setErrors(nextErrors)

        if (!Object.keys(nextErrors).length) {
            onApply(draft)
        }
    }

    function reset() {
        setDraft({ ...DEFAULT_FILTERS })
        setErrors({})
        onApply({ ...DEFAULT_FILTERS })
    }

    function select(key, label, options, disabled = false) {
        return (
            <label className="books-filter-field">
                <span>{label}</span>
                <select
                    value={draft[key]}
                    disabled={disabled}
                    onChange={(event) => change(key, event.target.value)}
                >
                    {options.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </label>
        )
    }

    return (
        <form className="books-filters" onSubmit={submit}>
            <div className="books-filter-grid">
                <label className="books-filter-field books-search">
                    <span>Search books</span>
                    <input
                        type="search"
                        maxLength={255}
                        placeholder="Title, author, ISBN or category"
                        value={draft.search}
                        onChange={(event) => change('search', event.target.value)}
                    />
                    {errors.search && <small>{errors.search}</small>}
                </label>

                {select('categoryId', 'Category', [
                    { value: '', label: 'All categories' },
                    ...categories.map((category) => ({
                        value: category.id,
                        label: category.name
                            + (category.isActive ? '' : ' (inactive)'),
                    })),
                ], categoriesLoading || Boolean(categoriesError))}

                {select('status', 'Publication status', [
                    { value: '', label: 'All statuses' },
                    ...BOOK_STATUSES,
                ])}

                {select('featured', 'Featured', [
                    { value: '', label: 'All books' },
                    { value: 'true', label: 'Featured' },
                    { value: 'false', label: 'Not featured' },
                ])}

                {select('inStock', 'Availability', [
                    { value: '', label: 'All availability' },
                    { value: 'true', label: 'In stock' },
                    { value: 'false', label: 'Out of stock' },
                ])}

                {['minPrice', 'maxPrice'].map((key) => (
                    <label className="books-filter-field" key={key}>
                        <span>
                            {key === 'minPrice' ? 'Minimum price' : 'Maximum price'}
                        </span>
                        <input
                            inputMode="decimal"
                            value={draft[key]}
                            placeholder="KES"
                            maxLength={13}
                            onChange={(event) => change(key, event.target.value)}
                            aria-invalid={Boolean(errors[key])}
                        />
                        {errors[key] && <small>{errors[key]}</small>}
                    </label>
                ))}

                {select('sort', 'Sort by', BOOK_SORTS)}
            </div>

            <div className="books-filter-actions">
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