import { useState } from 'react'
import { Link } from 'react-router-dom'

import Button from '../../components/common/Button.jsx'
import StatusBadge from '../../components/common/StatusBadge.jsx'

import {
    formatPrice,
    formatDate,
    safeImageUrl,
    BOOK_STATUSES,
} from './books.utils.js'

import './BookDetails.css'

function Detail({ label, value }) {
    return (
        <div className="book-detail-field">
            <dt>{label}</dt>
            <dd>{value ?? 'Not set'}</dd>
        </div>
    )
}

function Cover({ url, title }) {
    const [failed, setFailed] = useState(false)
    const source = safeImageUrl(url)

    if (!source || failed) {
        return (
            <div className="book-detail-cover-placeholder">
                No cover image
            </div>
        )
    }

    return (
        <img
            className="book-detail-cover"
            src={source}
            alt={`${title} cover`}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
        />
    )
}

export default function BookDetails({
    book,
    onEdit,
    onStatus,
    onFeatured,
    busy,
}) {
    const hiddenByCategory =
        book.status === 'published'
        && book.categoryActive === false

    return (
        <div className="book-details">
            {hiddenByCategory && (
                <div className="book-detail-warning">
                    This published book is hidden from the storefront
                    because its category is inactive.
                </div>
            )}

            <section className="book-detail-summary">
                <Cover
                    key={book.coverImage || 'empty'}
                    url={book.coverImage}
                    title={book.title}
                />

                <div className="book-detail-summary-content">
                    <div className="book-detail-badges">
                        <StatusBadge status={book.status} />

                        {book.isFeatured && (
                            <span className="book-featured-label">Featured</span>
                        )}
                    </div>

                    <h2>{book.title}</h2>
                    <p>{book.author}</p>

                    <strong className="book-detail-price">
                        {formatPrice(book.price, book.currency)}
                    </strong>

                    {book.compareAtPrice != null && (
                        <p className="book-compare-price">
                            Compare-at: {formatPrice(
                                book.compareAtPrice,
                                book.currency,
                            )}
                        </p>
                    )}

                    <div className="book-detail-actions">
                        <Button disabled={busy} onClick={onEdit}>
                            Edit book
                        </Button>

                        <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => onFeatured(book)}
                        >
                            {book.isFeatured
                                ? 'Remove featured status'
                                : 'Mark as featured'}
                        </Button>
                    </div>
                </div>
            </section>

            <section className="book-detail-panel">
                <h3>Publication status</h3>

                <div className="book-detail-actions">
                    {BOOK_STATUSES
                        .filter((status) => status.value !== book.status)
                        .map((status) => (
                            <Button
                                key={status.value}
                                variant={status.value === 'archived'
                                    ? 'danger'
                                    : 'secondary'}
                                disabled={
                                    busy
                                    || (
                                        status.value === 'published'
                                        && book.categoryActive === false
                                    )
                                }
                                onClick={() => onStatus(book, status.value)}
                            >
                                {status.value === 'published'
                                    ? 'Publish book'
                                    : status.value === 'archived'
                                        ? 'Archive book'
                                        : 'Move to draft'}
                            </Button>
                        ))}
                </div>

                {book.categoryActive === false && (
                    <p className="book-detail-muted">
                        Activate or change the category before publishing.
                    </p>
                )}
            </section>

            <section className="book-detail-panel">
                <h3>Catalogue information</h3>

                <dl className="book-detail-grid">
                    <Detail label="Book ID" value={book.id} />
                    <Detail label="Category" value={book.categoryName || 'Uncategorized'} />
                    <Detail label="Slug" value={book.slug} />
                    <Detail label="ISBN" value={book.isbn} />
                    <Detail label="Publisher" value={book.publisher} />
                    <Detail label="Publication date" value={book.publicationDate} />
                    <Detail label="Language" value={book.language} />
                    <Detail label="Format" value={book.format} />
                    <Detail label="Pages" value={book.pageCount} />
                    <Detail label="Currency" value={book.currency} />
                    <Detail label="Created" value={formatDate(book.createdAt)} />
                    <Detail label="Last updated" value={formatDate(book.updatedAt)} />
                </dl>
            </section>

            <section className="book-detail-panel">
                <h3>Inventory</h3>

                <dl className="book-detail-grid">
                    <Detail label="Stock quantity" value={book.stockQuantity} />

                    <Detail
                        label="Availability"
                        value={
                            <StatusBadge
                                status={book.inStock ? 'in_stock' : 'out_of_stock'}
                            />
                        }
                    />
                </dl>

                <Link className="book-inventory-link" to="/inventory">
                    Open inventory management
                </Link>
            </section>

            <section className="book-detail-panel">
                <h3>Short description</h3>
                <p className="book-detail-description">
                    {book.shortDescription || 'No short description.'}
                </p>

                <h3>Full description</h3>
                <p className="book-detail-description">
                    {book.description || 'No description.'}
                </p>
            </section>

            <section className="book-detail-panel">
                <h3>Additional images</h3>

                {book.images?.length ? (
                    <div className="book-detail-gallery">
                        {book.images.map((url, index) => (
                            <Cover
                                key={`${index}-${url}`}
                                url={url}
                                title={`${book.title} image ${index + 1}`}
                            />
                        ))}
                    </div>
                ) : (
                    <p className="book-detail-muted">
                        No additional images.
                    </p>
                )}
            </section>
        </div>
    )
}