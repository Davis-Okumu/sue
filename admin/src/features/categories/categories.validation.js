export const DEFAULT_FILTERS = {
    search: '',
    isActive: '',
    sort: 'display_order',
}

export const CATEGORY_SORTS = [
    { value: 'display_order', label: 'Display order' },
    { value: 'name_asc', label: 'Name A-Z' },
    { value: 'name_desc', label: 'Name Z-A' },
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
]

export function safeCategoryImage(value) {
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
            ['http:', 'https:'].includes(parsed.protocol)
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

export function createCategoryForm(category = null) {
    return {
        name: category?.name ?? '',
        slug: category?.slug ?? '',
        description: category?.description ?? '',
        imageUrl: category?.imageUrl ?? '',
        sortOrder: String(category?.sortOrder ?? 0),
        isActive: category ? category.isActive === true : true,
    }
}

export function validateCategory(form, editing = false) {
    const errors = {}

    const name = form.name.trim()
    const slug = form.slug.trim()

    if (!name || name.length > 150) {
        errors.name = 'Enter a category name of 1 to 150 characters.'
    }

    if (
        (editing && !slug)
        || (
            slug && (
                slug.length > 180
                || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
            )
        )
    ) {
        errors.slug = 'Use lowercase letters, numbers and single hyphens.'
    }

    if (form.description.trim().length > 15000) {
        errors.description = 'Use at most 15,000 characters.'
    }

    if (
        form.imageUrl.trim()
        && !safeCategoryImage(form.imageUrl)
    ) {
        errors.imageUrl = 'Enter a valid HTTP(S) or relative image URL.'
    }

    if (
        !/^\d+$/.test(form.sortOrder)
        || Number(form.sortOrder) > 2147483647
    ) {
        errors.sortOrder = 'Enter a whole number from 0 to 2147483647.'
    }

    return errors
}

export function buildCategoryPayload(form, editing = false) {
    const body = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        imageUrl: form.imageUrl.trim() || null,
        sortOrder: Number(form.sortOrder),
    }

    if (form.slug.trim()) {
        body.slug = form.slug.trim()
    }

    // Existing category status is managed through
    // the dedicated confirmation workflow.
    if (!editing) {
        body.isActive = form.isActive === true
    }

    return body
}

export function categoryError(error) {
    if (error?.code === 'BOOK_CATEGORY_NOT_EMPTY') {
        return 'Move all books to another category before deleting this category.'
    }

    if (error?.code === 'BOOK_CATEGORY_NOT_FOUND') {
        return 'This category no longer exists. Refresh the catalogue.'
    }

    return error?.message
        || 'The category operation could not be completed.'
}

export function categoryFieldErrors(error) {
    const errors = {}

    if (Array.isArray(error?.details)) {
        for (const issue of error.details) {
            if (issue?.field && issue?.message) {
                const key = String(issue.field)
                    .replace(/^body\./, '')
                    .split('.')[0]

                errors[key] = String(issue.message)
            }
        }
    }

    return errors
}