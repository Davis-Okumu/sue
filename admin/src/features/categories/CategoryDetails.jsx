import { useState } from 'react'
import { Tags } from 'lucide-react'
import { Link } from 'react-router-dom'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'

import {
    safeCategoryImage,
} from './categories.validation.js'

import './CategoryDetails.css'

export function CategoryImage({
    category,
    className = '',
}) {
    const [failed, setFailed] = useState(false)

    const source = safeCategoryImage(category.imageUrl)

    return (
        <div className={`category-image ${className}`}>
            {source && !failed ? (
                <img
                    src={source}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                />
            ) : (
                <Tags size={24} aria-hidden="true" />
            )}
        </div>
    )
}

function Detail({ label, value }) {
    return (
        <div className="category-detail-field">
            <dt>{label}</dt>
            <dd>{value ?? 'Not set'}</dd>
        </div>
    )
}

function formatDate(value) {
    if (!value) return 'Not set'

    const date = new Date(value)

    if (!Number.isFinite(date.getTime())) {
        return String(value)
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export default function CategoryDetails({
    category,
    busy,
    onEdit,
    onStatus,
    onDelete,
}) {
    const canDelete = category.bookCount === 0

    return (
        <div className="category-details">
            {!category.isActive && (
                <div className="category-detail-warning">
                    This category is inactive. Books assigned to it
                    may be hidden from the storefront.
                </div>
            )}

            <section className="category-detail-summary">
                <CategoryImage
                    key={category.imageUrl || 'empty'}
                    category={category}
                    className="category-detail-image"
                />

                <div className="category-detail-summary-text">
                    <StatusBadge status={
                        category.isActive ? 'active' : 'inactive'
                    } />

                    <h2>{category.name}</h2>

                    <p>{category.slug}</p>

                    <div className="category-detail-actions">
                        <Button
                            disabled={busy}
                            onClick={onEdit}
                        >
                            Edit category
                        </Button>

                        <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => onStatus(category)}
                        >
                            {category.isActive
                                ? 'Deactivate'
                                : 'Activate'}
                        </Button>
                    </div>
                </div>
            </section>

            <div className="category-count-grid">
                <section className="category-count-card">
                    <span>Total books</span>
                    <strong>{category.bookCount ?? 'Unavailable'}</strong>
                </section>

                <section className="category-count-card">
                    <span>Published books</span>
                    <strong>
                        {category.publishedBookCount ?? 'Unavailable'}
                    </strong>
                </section>

                <section className="category-count-card">
                    <span>Display order</span>
                    <strong>{category.sortOrder}</strong>
                </section>
            </div>

            <section className="category-detail-panel">
                <h3>Category information</h3>

                <dl className="category-detail-grid">
                    <Detail label="Category ID" value={category.id} />
                    <Detail label="Name" value={category.name} />
                    <Detail label="Slug" value={category.slug} />
                    <Detail
                        label="Created"
                        value={formatDate(category.createdAt)}
                    />
                    <Detail
                        label="Display order"
                        value={category.sortOrder}
                    />
                    <Detail
                        label="Status"
                        value={category.isActive ? 'Active' : 'Inactive'}
                    />
                </dl>
            </section>

            <section className="category-detail-panel">
                <h3>Description</h3>

                <p className="category-detail-description">
                    {category.description || 'No description provided.'}
                </p>
            </section>

            <section className="category-detail-panel">
                <h3>Associated books</h3>

                <p className="category-detail-muted">
                    Manage book assignments from the book catalogue.
                </p>

                <Link
                    className="category-books-link"
                    to="/books"
                >
                    Open books management
                </Link>
            </section>

            <section className="category-delete-panel">
                <h3>Delete category</h3>

                <p>
                    {canDelete
                        ? 'This category has no assigned books and can be deleted permanently.'
                        : 'Move all assigned books to another category before deleting this category.'}
                </p>

                <Button
                    variant="danger"
                    disabled={busy || !canDelete}
                    onClick={() => onDelete(category)}
                >
                    Delete category
                </Button>
            </section>
        </div>
    )
}