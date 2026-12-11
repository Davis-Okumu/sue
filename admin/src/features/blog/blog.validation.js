const MAX_ID = 18446744073709551615n

export function assertId(value) {
    const id = String(value ?? '')

    if (
        !/^[1-9]\d{0,19}$/.test(id) ||
        BigInt(id) > MAX_ID
    ) {
        throw new Error('Invalid record identifier.')
    }

    return id
}

function text(value, label, maximum, required = false) {
    const result = String(value ?? '').trim()

    if (required && !result) {
        throw new Error(`${label} is required.`)
    }

    if (result.length > maximum) {
        throw new Error(`${label} cannot exceed ${maximum} characters.`)
    }

    return result
}

function slug(value) {
    const result = text(value, 'Slug', 180)

    if (result && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(result)) {
        throw new Error('Use lowercase letters, numbers and hyphens for the slug.')
    }

    return result
}

export function validImageUrl(value) {
    if (!value) return true
    if (value.length > 1000) return false

    if (
        value.startsWith('/') &&
        !value.startsWith('//') &&
        !value.includes('\\') &&
        !/[\u0000-\u0020]/.test(value)
    ) {
        return true
    }

    try {
        const url = new URL(value)

        return (
            ['http:', 'https:'].includes(url.protocol) &&
            !url.username &&
            !url.password
        )
    } catch {
        return false
    }
}

export function articlePayload(form, original = null) {
    const title = text(form.title, 'Title', 255, true)
    const author = text(form.author, 'Author', 255, true)
    const articleSlug = slug(form.slug)
    const content = text(form.content, 'Content', 200000)
    const excerpt = text(form.excerpt, 'Excerpt', 5000)
    const imageUrl = text(form.imageUrl, 'Image URL', 1000)

    if (/[<>]/.test(content)) {
        throw new Error('Article content must be plain text without angle brackets.')
    }

    if (original?.status === 'published' && !content) {
        throw new Error('Published articles require content.')
    }

    if (!validImageUrl(imageUrl)) {
        throw new Error('Provide a valid HTTP, HTTPS or root-relative image URL.')
    }

    const tags = [...new Set(
        String(form.tags ?? '')
            .split('\n')
            .map((tag) => tag.trim())
            .filter(Boolean),
    )]

    if (tags.length > 30 || tags.some((tag) => tag.length > 80)) {
        throw new Error('Use at most 30 tags, each no longer than 80 characters.')
    }

    const body = {
        title,
        author,
        content,
        excerpt: excerpt || null,
        imageUrl: imageUrl || null,
        categoryId: form.categoryId ? assertId(form.categoryId) : null,
        tags,
    }

    if (articleSlug) {
        body.slug = articleSlug
    } else if (original) {
        throw new Error('An existing article slug cannot be empty.')
    }

    const readingTime = String(form.readingTimeMinutes ?? '').trim()

    if (readingTime) {
        if (
            !/^[1-9]\d{0,3}$/.test(readingTime) ||
            Number(readingTime) > 1440
        ) {
            throw new Error('Reading time must be between 1 and 1440 minutes.')
        }

        body.readingTimeMinutes = Number(readingTime)
    }

    if (!original) return body

    const changes = Object.fromEntries(
        Object.entries(body).filter(
            ([key, value]) =>
                JSON.stringify(value) !== JSON.stringify(original[key]),
        ),
    )

    if (
        !readingTime &&
        original.readingTimeMinutes !== null &&
        !Object.hasOwn(changes, 'content')
    ) {
        changes.readingTimeMinutes = null
    }

    if (!Object.keys(changes).length) {
        throw new Error('No article changes to save.')
    }

    return changes
}

export function categoryPayload(form, original = null) {
    const name = text(form.name, 'Category name', 150, true)
    const categorySlug = slug(form.slug)

    const body = {
        name,
        description: text(
            form.description,
            'Description',
            10000,
        ) || null,
    }

    if (categorySlug) {
        body.slug = categorySlug
    } else if (original) {
        throw new Error('An existing category slug cannot be empty.')
    }

    if (!original) {
        body.isActive = Boolean(form.isActive)
        return body
    }

    const changes = Object.fromEntries(
        Object.entries(body).filter(
            ([key, value]) => value !== original[key],
        ),
    )

    if (!Object.keys(changes).length) {
        throw new Error('No category changes to save.')
    }

    return changes
}

export function publicationPayload(status, schedule = '') {
    if (!['draft', 'published', 'archived'].includes(status)) {
        throw new Error('Invalid article status.')
    }

    if (!schedule) return { status }

    if (
        status !== 'published' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(schedule)
    ) {
        throw new Error('Invalid publication schedule.')
    }

    const date = new Date(`${schedule}:00+03:00`)

    if (
        !Number.isFinite(date.getTime()) ||
        date.getUTCFullYear() < 1000 ||
        date.getUTCFullYear() > 9999 ||
        date.getTime() <= Date.now()
    ) {
        throw new Error('Select a valid future publication date.')
    }

    return {
        status,
        publishedAt: date.toISOString(),
    }
}