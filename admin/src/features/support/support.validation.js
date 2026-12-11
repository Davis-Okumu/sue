import { assertSupportId } from './support.api.js'

import {
    ARTICLE_STATUSES,
    MESSAGE_STATUSES,
    canTransitionMessage,
    supportTextToArray,
    arrayToSupportText,
} from './support.utils.js'

/* =========================================================
   VALIDATION CONTRACTS
========================================================= */

export const SUPPORT_LIMITS = Object.freeze({
    slug: 128,
    category: 150,
    faqQuestion: 500,
    faqAnswer: 20000,
    categoryTitle: 200,
    categoryDescription: 1000,
    categoryIcon: 50,
    articleTitle: 300,
    articleQuestion: 500,
    articleExcerpt: 500,
    articleAnswer: 20000,
    paragraph: 5000,
    paragraphs: 100,
    keyword: 100,
    keywords: 50,
    tag: 100,
    tags: 30,
    actionLabel: 100,
    actionHref: 1000,
    sortOrderMin: -2147483648,
    sortOrderMax: 2147483647,
})

const SLUG_PATTERN =
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const EDITABLE_RESOURCES = Object.freeze([
    'faqs',
    'categories',
    'articles',
])

export class SupportValidationError extends Error {
    constructor(errors) {
        super('Please correct the highlighted support fields.')

        this.name = 'SupportValidationError'
        this.errors = errors
    }
}

/* =========================================================
   FIELD VALIDATION
========================================================= */

function requiredText(value, max, field, errors) {
    const result = String(value ?? '').trim()

    if (!result) {
        errors[field] = 'This field is required.'
    } else if (result.length > max) {
        errors[field] = `Maximum ${max} characters.`
    }

    return result
}

function nullableText(value, max, field, errors) {
    const result = String(value ?? '').trim()

    if (result.length > max) {
        errors[field] = `Maximum ${max} characters.`
    }

    return result || null
}

function validateSlug(value, errors) {
    const result = requiredText(
        value,
        SUPPORT_LIMITS.slug,
        'slug',
        errors,
    )

    if (result && !SLUG_PATTERN.test(result)) {
        errors.slug =
            'Use lowercase letters, numbers and single hyphens.'
    }

    return result
}

function validateSortOrder(value, errors) {
    const input = String(value ?? '').trim()

    if (!/^-?\d+$/.test(input)) {
        errors.sortOrder = 'Enter a valid whole number.'
        return 0
    }

    const result = Number(input)

    if (
        !Number.isInteger(result) ||
        result < SUPPORT_LIMITS.sortOrderMin ||
        result > SUPPORT_LIMITS.sortOrderMax
    ) {
        errors.sortOrder = 'Sort order is outside the supported range.'
    }

    return result
}

function validateBoolean(value, field, errors) {
    if (typeof value !== 'boolean') {
        errors[field] = 'A boolean value is required.'
    }

    return value === true
}

function validateIdentifier(value, field, errors) {
    try {
        return assertSupportId(value)
    } catch {
        errors[field] = 'Select a valid record.'
        return ''
    }
}

function validateArray(
    value,
    maxItems,
    maxLength,
    field,
    errors,
) {
    const items = supportTextToArray(value)

    if (items.length > maxItems) {
        errors[field] = `Maximum ${maxItems} entries.`
    } else if (
        items.some((item) => item.length > maxLength)
    ) {
        errors[field] =
            `Each entry must contain at most ${maxLength} characters.`
    }

    return items.length ? items : null
}

function validateAction(form, errors) {
    const label = String(form.actionLabel ?? '').trim()
    const href = String(form.actionHref ?? '').trim()

    if (!label && !href) {
        return null
    }

    const result = {
        label: requiredText(
            label,
            SUPPORT_LIMITS.actionLabel,
            'actionLabel',
            errors,
        ),

        href: requiredText(
            href,
            SUPPORT_LIMITS.actionHref,
            'actionHref',
            errors,
        ),
    }

    if (href) {
        const hasControlCharacters =
            /[\u0000-\u0020\u007f\\]/.test(href)

        const isRelative =
            href.startsWith('/') &&
            !href.startsWith('//')

        let isHttps = false

        try {
            const url = new URL(href)

            isHttps =
                url.protocol === 'https:' &&
                Boolean(url.hostname) &&
                !url.username &&
                !url.password
        } catch {
            // Relative paths are validated separately.
        }

        if (
            hasControlCharacters ||
            (!isRelative && !isHttps)
        ) {
            errors.actionHref =
                'Enter a site-relative path or a valid HTTPS address.'
        }
    }

    return result
}

/* =========================================================
   INITIAL FORM VALUES
========================================================= */

export function createFaqForm(record = null) {
    return {
        category: record?.category ?? '',
        question: record?.question ?? '',
        answer: record?.answer ?? '',
        sortOrder: record?.sortOrder ?? 0,
        isPublished: record?.isPublished === true,
    }
}

export function createCategoryForm(record = null) {
    return {
        slug: record?.slug ?? '',
        title: record?.title ?? '',
        description: record?.description ?? '',
        icon: record?.icon ?? '',
        isActive: record?.isActive === true,
        isFeatured: record?.isFeatured === true,
        sortOrder: record?.sortOrder ?? 0,
    }
}

export function createArticleForm(record = null) {
    return {
        categoryId: record?.categoryId ?? '',
        slug: record?.slug ?? '',
        title: record?.title ?? '',
        question: record?.question ?? '',
        excerpt: record?.excerpt ?? '',
        answer: record?.answer ?? '',

        paragraphs: arrayToSupportText(
            record?.paragraphs,
        ),

        keywords: arrayToSupportText(
            record?.keywords,
        ),

        tags: arrayToSupportText(
            record?.tags,
        ),

        actionLabel: record?.action?.label ?? '',
        actionHref: record?.action?.href ?? '',

        isFeatured: record?.isFeatured === true,
        isPopular: record?.isPopular === true,
        sortOrder: record?.sortOrder ?? 0,
        status: record?.status ?? 'draft',
    }
}

export function createSupportForm(
    resource,
    record = null,
) {
    switch (resource) {
        case 'faqs':
            return createFaqForm(record)

        case 'categories':
            return createCategoryForm(record)

        case 'articles':
            return createArticleForm(record)

        default:
            throw new Error(
                'This support resource is not editable.',
            )
    }
}

/* =========================================================
   FAQ VALIDATION
========================================================= */

export function validateFaqForm(form) {
    const errors = {}

    const payload = {
        category: requiredText(
            form.category,
            SUPPORT_LIMITS.category,
            'category',
            errors,
        ),

        question: requiredText(
            form.question,
            SUPPORT_LIMITS.faqQuestion,
            'question',
            errors,
        ),

        answer: requiredText(
            form.answer,
            SUPPORT_LIMITS.faqAnswer,
            'answer',
            errors,
        ),

        sortOrder: validateSortOrder(
            form.sortOrder,
            errors,
        ),

        isPublished: validateBoolean(
            form.isPublished,
            'isPublished',
            errors,
        ),
    }

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        payload,
    }
}

/* =========================================================
   CATEGORY VALIDATION
========================================================= */

export function validateCategoryForm(form) {
    const errors = {}

    const payload = {
        slug: validateSlug(form.slug, errors),

        title: requiredText(
            form.title,
            SUPPORT_LIMITS.categoryTitle,
            'title',
            errors,
        ),

        description: nullableText(
            form.description,
            SUPPORT_LIMITS.categoryDescription,
            'description',
            errors,
        ),

        icon: nullableText(
            form.icon,
            SUPPORT_LIMITS.categoryIcon,
            'icon',
            errors,
        ),

        isActive: validateBoolean(
            form.isActive,
            'isActive',
            errors,
        ),

        isFeatured: validateBoolean(
            form.isFeatured,
            'isFeatured',
            errors,
        ),

        sortOrder: validateSortOrder(
            form.sortOrder,
            errors,
        ),
    }

    if (
        payload.isFeatured &&
        !payload.isActive
    ) {
        errors.isFeatured =
            'Only active categories can be featured.'
    }

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        payload,
    }
}

/* =========================================================
   ARTICLE VALIDATION
========================================================= */

export function validateArticleForm(
    form,
    options = {},
) {
    const errors = {}

    const payload = {
        categoryId: validateIdentifier(
            form.categoryId,
            'categoryId',
            errors,
        ),

        slug: validateSlug(
            form.slug,
            errors,
        ),

        title: requiredText(
            form.title,
            SUPPORT_LIMITS.articleTitle,
            'title',
            errors,
        ),

        question: nullableText(
            form.question,
            SUPPORT_LIMITS.articleQuestion,
            'question',
            errors,
        ),

        excerpt: nullableText(
            form.excerpt,
            SUPPORT_LIMITS.articleExcerpt,
            'excerpt',
            errors,
        ),

        answer: nullableText(
            form.answer,
            SUPPORT_LIMITS.articleAnswer,
            'answer',
            errors,
        ),

        paragraphs: validateArray(
            form.paragraphs,
            SUPPORT_LIMITS.paragraphs,
            SUPPORT_LIMITS.paragraph,
            'paragraphs',
            errors,
        ),

        keywords: validateArray(
            form.keywords,
            SUPPORT_LIMITS.keywords,
            SUPPORT_LIMITS.keyword,
            'keywords',
            errors,
        ),

        tags: validateArray(
            form.tags,
            SUPPORT_LIMITS.tags,
            SUPPORT_LIMITS.tag,
            'tags',
            errors,
        ),

        action: validateAction(
            form,
            errors,
        ),

        isFeatured: validateBoolean(
            form.isFeatured,
            'isFeatured',
            errors,
        ),

        isPopular: validateBoolean(
            form.isPopular,
            'isPopular',
            errors,
        ),

        sortOrder: validateSortOrder(
            form.sortOrder,
            errors,
        ),

        status: form.status,
    }

    if (!ARTICLE_STATUSES.includes(payload.status)) {
        errors.status = 'Select a valid article status.'
    }

    if (payload.status === 'published') {
        if (
            !payload.answer &&
            !payload.paragraphs?.length
        ) {
            errors.answer =
                'Published articles require an answer or paragraphs.'
        }

        if (
            options.category &&
            String(options.category.id) === payload.categoryId &&
            options.category.isActive !== true
        ) {
            errors.categoryId =
                'Activate the parent category before publishing.'
        }
    }

    if (payload.status !== 'published') {
        if (payload.isFeatured) {
            errors.isFeatured =
                'Only published articles can be featured.'
        }

        if (payload.isPopular) {
            errors.isPopular =
                'Only published articles can be popular.'
        }
    }

    return {
        valid: Object.keys(errors).length === 0,
        errors,
        payload,
    }
}

/* =========================================================
   SHARED FORM VALIDATION
========================================================= */

export function validateSupportForm(
    resource,
    form,
    options = {},
) {
    if (!EDITABLE_RESOURCES.includes(resource)) {
        throw new Error(
            'This support resource is not editable.',
        )
    }

    switch (resource) {
        case 'faqs':
            return validateFaqForm(form)

        case 'categories':
            return validateCategoryForm(form)

        case 'articles':
            return validateArticleForm(form, options)

        default:
            throw new Error('Unsupported resource.')
    }
}

export function buildSupportPayload(
    resource,
    form,
    options = {},
) {
    const result = validateSupportForm(
        resource,
        form,
        options,
    )

    if (!result.valid) {
        throw new SupportValidationError(
            result.errors,
        )
    }

    return result.payload
}

function equalValues(left, right) {
    if (Object.is(left, right)) {
        return true
    }

    if (
        Array.isArray(left) &&
        Array.isArray(right)
    ) {
        return (
            left.length === right.length &&
            left.every(
                (value, index) =>
                    equalValues(value, right[index]),
            )
        )
    }

    if (
        left &&
        right &&
        typeof left === 'object' &&
        typeof right === 'object'
    ) {
        const keys = Object.keys(left)

        return (
            keys.length === Object.keys(right).length &&
            keys.every(
                (key) =>
                    Object.hasOwn(right, key) &&
                    equalValues(left[key], right[key]),
            )
        )
    }

    return false
}

export function buildSupportUpdatePayload(
    resource,
    form,
    originalRecord,
    options = {},
) {
    if (!originalRecord) {
        throw new Error(
            'An original support record is required.',
        )
    }

    const current = buildSupportPayload(
        resource,
        form,
        options,
    )

    const changes = {}

    for (const [key, value] of Object.entries(current)) {
        if (!equalValues(value, originalRecord[key])) {
            changes[key] = value
        }
    }

    if (Object.keys(changes).length === 0) {
        throw new SupportValidationError({
            form: 'No changes have been made.',
        })
    }

    return changes
}

/* =========================================================
   MESSAGE STATUS VALIDATION
========================================================= */

export function buildMessageStatusPayload(
    expectedStatus,
    status,
) {
    if (
        !MESSAGE_STATUSES.includes(expectedStatus) ||
        !MESSAGE_STATUSES.includes(status)
    ) {
        throw new Error('Invalid message status.')
    }

    if (
        status !== expectedStatus &&
        !canTransitionMessage(expectedStatus, status)
    ) {
        throw new Error(
            'Invalid message status transition.',
        )
    }

    return {
        status,
        expectedStatus,
    }
}

/* =========================================================
   ARTICLE STATUS VALIDATION
========================================================= */

export function validateArticleStatus(status) {
    if (!ARTICLE_STATUSES.includes(status)) {
        throw new Error('Invalid article status.')
    }

    return status
}