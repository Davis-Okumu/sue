export const BOOK_STATUSES = [
    { value: 'draft', label: 'Draft' },
    { value: 'published', label: 'Published' },
    { value: 'archived', label: 'Archived' },
]

export const BOOK_SORTS = [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'title_asc', label: 'Title A-Z' },
    { value: 'title_desc', label: 'Title Z-A' },
    { value: 'price_asc', label: 'Lowest price' },
    { value: 'price_desc', label: 'Highest price' },
    { value: 'stock_asc', label: 'Lowest stock' },
    { value: 'stock_desc', label: 'Highest stock' },
]

export const DEFAULT_FILTERS = {
    search: '',
    categoryId: '',
    status: '',
    featured: '',
    inStock: '',
    minPrice: '',
    maxPrice: '',
    sort: 'newest',
}

export const EMPTY_BOOK = {
    title: '',
    author: '',
    slug: '',
    categoryId: '',
    isbn: '',
    shortDescription: '',
    description: '',
    price: '',
    compareAtPrice: '',
    coverImage: '',
    images: '',
    publisher: '',
    publicationDate: '',
    pageCount: '',
    language: 'English',
    format: '',
    isFeatured: false,
}

export function createBookForm(book) {
    if (!book) return { ...EMPTY_BOOK }

    const result = { ...EMPTY_BOOK }

    for (const key of Object.keys(result)) {
        if (key === 'images') {
            result.images = Array.isArray(book.images)
                ? book.images.join('\n')
                : ''
        } else if (key === 'isFeatured') {
            result.isFeatured = book.isFeatured === true
        } else {
            result[key] = book[key] == null
                ? ''
                : String(book[key])
        }
    }

    return result
}

export function formatPrice(value, currency = 'KES') {
    if (value == null || value === '') return 'Not set'

    const amount = Number(value)

    if (!Number.isFinite(amount)) return 'Unavailable'

    return new Intl.NumberFormat('en-KE', {
        style: 'currency',
        currency: currency === 'KES' ? currency : 'KES',
        minimumFractionDigits: 2,
    }).format(amount)
}

export function formatDate(value) {
    if (!value) return 'Not set'

    const date = new Date(value)

    if (!Number.isFinite(date.getTime())) return String(value)

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function buildBooksQuery(filters, page, limit) {
    const query = { page, limit }

    for (const [key, value] of Object.entries(filters)) {
        const normalized = String(value).trim()

        if (normalized !== '') {
            query[key] = normalized
        }
    }

    return query
}

export function safeImageUrl(value) {
    if (typeof value !== 'string') return null

    const url = value.trim()

    if (
        !url
        || url.length > 1000
        || /[\\\u0000-\u0020]/.test(url)
    ) {
        return null
    }

    if (url.startsWith('/') && !url.startsWith('//')) {
        return url
    }

    try {
        const parsed = new URL(url)

        if (
            ['https:', 'http:'].includes(parsed.protocol)
            && !parsed.username
            && !parsed.password
        ) {
            return parsed.href
        }
    } catch {
        return null
    }

    return null
}

export function errorMessage(error) {
    return error?.message || 'The operation could not be completed.'
}

export function fieldErrors(error) {
    const errors = {}

    if (Array.isArray(error?.details)) {
        for (const issue of error.details) {
            if (issue?.field && issue?.message) {
                const field = String(issue.field)
                    .replace(/^body\./, '')
                    .split('.')[0]

                errors[field] = String(issue.message)
            }
        }
    }

    return errors
}