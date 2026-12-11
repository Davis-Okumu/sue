import { safeImageUrl } from './books.utils.js'

const PRICE = /^\d{1,10}(?:\.\d{1,2})?$/

function minorUnits(value) {
    const [whole, fraction = ''] = value.split('.')

    return BigInt(whole) * 100n
        + BigInt(fraction.padEnd(2, '0'))
}

export function validateFilters(filters) {
    const errors = {}

    if (filters.search.trim().length > 255) {
        errors.search = 'Use at most 255 characters.'
    }

    for (const key of ['minPrice', 'maxPrice']) {
        if (filters[key] && !PRICE.test(filters[key])) {
            errors[key] = 'Enter a valid KES amount.'
        }
    }

    if (
        filters.minPrice
        && filters.maxPrice
        && !errors.minPrice
        && !errors.maxPrice
        && minorUnits(filters.minPrice) > minorUnits(filters.maxPrice)
    ) {
        errors.maxPrice = 'Maximum price must not be below minimum price.'
    }

    return errors
}

export function validateBook(form, { editing = false } = {}) {
    const errors = {}

    const textFields = {
        title: [255, true],
        author: [255, true],
        language: [80, true],
        publisher: [255, false],
        format: [80, false],
        shortDescription: [1000, false],
        description: [15000, false],
    }

    for (const [key, [max, required]] of Object.entries(textFields)) {
        const value = form[key].trim()

        if (required && !value) {
            errors[key] = 'This field is required.'
        } else if (value.length > max) {
            errors[key] = `Use at most ${max} characters.`
        }
    }

    const slug = form.slug.trim().toLowerCase()

    if (
        (editing && !slug)
        || (slug && (
            slug.length > 255
            || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
        ))
    ) {
        errors.slug = 'Use lowercase letters, numbers and single hyphens.'
    }

    if (form.categoryId) {
        const id = form.categoryId

        if (
            !/^\d{1,20}$/.test(id)
            || BigInt(id) < 1n
            || BigInt(id) > 18446744073709551615n
        ) {
            errors.categoryId = 'Select a valid category.'
        }
    }

    if (form.isbn.trim()) {
        const raw = form.isbn.trim()
        const isbn = raw.replaceAll('-', '').toUpperCase()

        if (
            raw.length > 20
            || !/^[0-9Xx-]+$/.test(raw)
            || !/^(?:\d{9}[\dX]|\d{13})$/.test(isbn)
        ) {
            errors.isbn = 'Enter an ISBN-10 or ISBN-13.'
        }
    }

    if (!PRICE.test(form.price.trim())) {
        errors.price = 'Enter a valid selling price with up to two decimals.'
    }

    if (form.compareAtPrice.trim()) {
        if (!PRICE.test(form.compareAtPrice.trim())) {
            errors.compareAtPrice = 'Enter a valid compare-at price.'
        } else if (
            !errors.price
            && minorUnits(form.compareAtPrice.trim())
                < minorUnits(form.price.trim())
        ) {
            errors.compareAtPrice = 'Cannot be below the selling price.'
        }
    }

    if (form.coverImage.trim() && !safeImageUrl(form.coverImage)) {
        errors.coverImage = 'Enter a valid HTTP(S) or relative image URL.'
    }

    const images = form.images
        .split(/\r?\n/)
        .map((value) => value.trim())
        .filter(Boolean)

    if (images.length > 20) {
        errors.images = 'A maximum of 20 additional images is supported.'
    } else if (images.some((value) => !safeImageUrl(value))) {
        errors.images = 'Every image must have a valid URL.'
    }

    if (form.pageCount.trim()) {
        const count = Number(form.pageCount)

        if (
            !/^\d+$/.test(form.pageCount)
            || !Number.isInteger(count)
            || count < 1
            || count > 4294967295
        ) {
            errors.pageCount = 'Enter a valid positive whole number.'
        }
    }

    if (form.publicationDate) {
        const value = form.publicationDate
        const date = new Date(`${value}T00:00:00.000Z`)

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(value)
            || value < '1000-01-01'
            || !Number.isFinite(date.getTime())
            || date.toISOString().slice(0, 10) !== value
        ) {
            errors.publicationDate = 'Enter a valid publication date.'
        }
    }

    return errors
}

export function buildBookPayload(form) {
    const nullable = (value) => value.trim() || null

    const body = {
        title: form.title.trim(),
        author: form.author.trim(),
        categoryId: form.categoryId || null,
        isbn: nullable(form.isbn)?.replaceAll('-', '').toUpperCase() ?? null,
        shortDescription: nullable(form.shortDescription),
        description: nullable(form.description),
        price: form.price.trim(),
        compareAtPrice: nullable(form.compareAtPrice),
        coverImage: nullable(form.coverImage),
        images: form.images
            .split(/\r?\n/)
            .map((value) => value.trim())
            .filter(Boolean),
        publisher: nullable(form.publisher),
        publicationDate: form.publicationDate || null,
        pageCount: form.pageCount.trim()
            ? Number(form.pageCount)
            : null,
        language: form.language.trim(),
        format: nullable(form.format),
        isFeatured: form.isFeatured === true,
    }

    if (form.slug.trim()) {
        body.slug = form.slug.trim().toLowerCase()
    }

    return body
}