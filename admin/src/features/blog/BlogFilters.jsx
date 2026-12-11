import { useState } from 'react'
import Button from '../../components/common/Button.jsx'
import { ARTICLE_FILTERS, CATEGORY_FILTERS } from './blog.utils.js'
import './BlogFilters.css'

export default function BlogFilters({
    mode = 'articles',
    value,
    onChange,
    categories = [],
    disabled = false,
}) {
    const [search, setSearch] = useState(value.search)

    const articleMode = mode === 'articles'
    const defaults = articleMode ? ARTICLE_FILTERS : CATEGORY_FILTERS

    const update = (key, next) => {
        onChange({ ...value, [key]: next, page: 1 })
    }

    const sorts = articleMode
        ? [
            ['newest', 'Newest first'],
            ['oldest', 'Oldest first'],
            ['title_asc', 'Title A-Z'],
            ['title_desc', 'Title Z-A'],
            ['recently_updated', 'Recently updated'],
        ]
        : [
            ['name_asc', 'Name A-Z'],
            ['name_desc', 'Name Z-A'],
            ['newest', 'Newest first'],
            ['oldest', 'Oldest first'],
            ['article_count', 'Most articles'],
        ]

    return (
        <form
            className="blog-filters"
            onSubmit={(event) => {
                event.preventDefault()
                update('search', search.trim())
            }}
        >
            <label>
                Search
                <input
                    value={search}
                    maxLength={150}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={articleMode ? 'Title or author' : 'Category name'}
                    disabled={disabled}
                />
            </label>

            {articleMode ? (
                <>
                    <label>
                        Status
                        <select
                            value={value.status}
                            onChange={(event) => update('status', event.target.value)}
                        >
                            <option value="">All statuses</option>
                            <option value="draft">Draft</option>
                            <option value="published">Published / scheduled</option>
                            <option value="archived">Archived</option>
                        </select>
                    </label>

                    <label>
                        Category
                        <select
                            value={value.categoryId}
                            onChange={(event) => update('categoryId', event.target.value)}
                        >
                            <option value="">All categories</option>
                            {categories.map((category) => (
                                <option key={category.id} value={category.id}>
                                    {category.name}
                                    {!category.isActive ? ' (inactive)' : ''}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        Featured
                        <select
                            value={value.featured}
                            onChange={(event) => update('featured', event.target.value)}
                        >
                            <option value="">All articles</option>
                            <option value="true">Featured</option>
                            <option value="false">Not featured</option>
                        </select>
                    </label>
                </>
            ) : (
                <label>
                    Status
                    <select
                        value={value.active}
                        onChange={(event) => update('active', event.target.value)}
                    >
                        <option value="">All categories</option>
                        <option value="true">Active</option>
                        <option value="false">Inactive</option>
                    </select>
                </label>
            )}

            <label>
                Sort by
                <select
                    value={value.sort}
                    onChange={(event) => update('sort', event.target.value)}
                >
                    {sorts.map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                    ))}
                </select>
            </label>

            <div className="blog-filter-actions">
                <Button type="submit" disabled={disabled}>
                    Search
                </Button>

                <Button
                    variant="secondary"
                    onClick={() => {
                        setSearch('')
                        onChange({ ...defaults })
                    }}
                >
                    Reset
                </Button>
            </div>
        </form>
    )
}