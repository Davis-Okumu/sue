export const ARTICLE_FILTERS = Object.freeze({
    search: '',
    status: '',
    categoryId: '',
    featured: '',
    sort: 'newest',
    page: 1,
    limit: 25,
})

export const CATEGORY_FILTERS = Object.freeze({
    search: '',
    active: '',
    sort: 'name_asc',
    page: 1,
    limit: 25,
})

export function formatDate(value) {
    if (!value) return 'Not set'

    const source = String(value)
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(source)
        ? `${source.replace(' ', 'T')}Z`
        : source

    const date = new Date(normalized)

    if (!Number.isFinite(date.getTime())) return 'Unavailable'

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function articleStatus(article) {
    if (article.status === 'published') {
        if (article.isPubliclyVisible) return 'Published'

        const source = String(article.publishedAt ?? '')
        const normalized = source.includes(' ')
            ? `${source.replace(' ', 'T')}Z`
            : source

        if (new Date(normalized).getTime() > Date.now()) {
            return 'Scheduled'
        }

        return 'Published - hidden'
    }

    return article.status === 'archived' ? 'Archived' : 'Draft'
}

export function errorMessage(error) {
    return error?.message || 'The operation could not be completed.'
}

export function uncertainMutation(error) {
    return Boolean(
        error?.retryable ||
        error?.status === 0 ||
        error?.status >= 500 ||
        !error?.status,
    )
}

export function count(value) {
    return Number.isSafeInteger(value) && value >= 0
        ? value.toLocaleString('en-KE')
        : 'Unavailable'
}

export function estimateReadingTime(content) {
    const words = String(content ?? '')
        .trim()
        .split(/\s+/u)
        .filter(Boolean).length

    return words ? Math.ceil(words / 200) : 0
}