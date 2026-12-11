/* =========================================================
   SUPPORT MANAGEMENT UTILITIES
========================================================= */

export const SUPPORT_RESOURCES = Object.freeze([
    'messages',
    'faqs',
    'categories',
    'articles',
])

export const SUPPORT_TABS = Object.freeze([
    { id: 'overview', label: 'Overview' },
    { id: 'messages', label: 'Customer Messages' },
    { id: 'faqs', label: 'FAQs' },
    { id: 'categories', label: 'Support Categories' },
    { id: 'articles', label: 'Knowledge Base' },
])

export const MESSAGE_STATUSES = Object.freeze([
    'new',
    'read',
    'resolved',
])

export const ARTICLE_STATUSES = Object.freeze([
    'draft',
    'published',
    'archived',
])

export const MESSAGE_TRANSITIONS = Object.freeze({
    new: Object.freeze(['read', 'resolved']),
    read: Object.freeze(['new', 'resolved']),
    resolved: Object.freeze(['read']),
})

export const SUPPORT_PAGE_SIZES = Object.freeze([
    10,
    25,
    50,
    100,
])

export const SUPPORT_SORT_OPTIONS = Object.freeze([
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
])

export const BOOLEAN_FILTER_OPTIONS = Object.freeze([
    { value: '', label: 'All' },
    { value: 'true', label: 'Yes' },
    { value: 'false', label: 'No' },
])

const STATUS_LABELS = Object.freeze({
    new: 'New',
    read: 'Read',
    resolved: 'Resolved',
    draft: 'Draft',
    published: 'Published',
    archived: 'Archived',
    unpublished: 'Unpublished',
    active: 'Active',
    inactive: 'Inactive',
})

const STATUS_TONES = Object.freeze({
    new: 'info',
    read: 'warning',
    resolved: 'success',
    draft: 'warning',
    published: 'success',
    archived: 'neutral',
    unpublished: 'neutral',
    active: 'success',
    inactive: 'neutral',
})

export function assertSupportResource(resource) {
    if (!SUPPORT_RESOURCES.includes(resource)) {
        throw new Error('Unsupported support resource.')
    }

    return resource
}

export function createSupportFilters(resource) {
    assertSupportResource(resource)

    const common = {
        page: 1,
        limit: 25,
        search: '',
        sort: 'newest',
    }

    switch (resource) {
        case 'messages':
            return {
                ...common,
                status: '',
                category: '',
                customerId: '',
            }

        case 'faqs':
            return {
                ...common,
                category: '',
                isPublished: '',
            }

        case 'categories':
            return {
                ...common,
                isActive: '',
                isFeatured: '',
            }

        case 'articles':
            return {
                ...common,
                categoryId: '',
                status: '',
                isFeatured: '',
                isPopular: '',
            }

        default:
            throw new Error('Unsupported support resource.')
    }
}

export function createEmptyPagination(limit = 25) {
    return {
        page: 1,
        limit,
        total: 0,
        totalPages: 0,
    }
}

export function getSupportStatus(resource, record) {
    if (!record) {
        return ''
    }

    switch (resource) {
        case 'messages':
        case 'articles':
            return record.status ?? ''

        case 'faqs':
            return record.isPublished
                ? 'published'
                : 'unpublished'

        case 'categories':
            return record.isActive
                ? 'active'
                : 'inactive'

        default:
            return ''
    }
}

export function getSupportStatusLabel(status) {
    return STATUS_LABELS[status] ?? 'Unknown'
}

export function getSupportStatusTone(status) {
    return STATUS_TONES[status] ?? 'neutral'
}

export function getMessageTransitions(status) {
    return [...(MESSAGE_TRANSITIONS[status] ?? [])]
}

export function canTransitionMessage(from, to) {
    return getMessageTransitions(from).includes(to)
}

export function formatSupportDate(value) {
    if (!value) {
        return '-'
    }

    let input = value

    if (
        typeof input === 'string' &&
        /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(input)
    ) {
        input = input.replace(' ', 'T') + 'Z'
    }

    const date = new Date(input)

    if (Number.isNaN(date.getTime())) {
        return '-'
    }

    return new Intl.DateTimeFormat('en-KE', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Africa/Nairobi',
    }).format(date)
}

export function formatSupportCount(value) {
    try {
        if (
            typeof value === 'string' &&
            /^\d+$/.test(value)
        ) {
            return new Intl.NumberFormat('en-KE')
                .format(BigInt(value))
        }

        if (
            typeof value === 'number' &&
            Number.isSafeInteger(value) &&
            value >= 0
        ) {
            return new Intl.NumberFormat('en-KE')
                .format(value)
        }
    } catch {
        return '-'
    }

    return '-'
}

export function truncateSupportText(value, max = 120) {
    const text = String(value ?? '').trim()

    if (text.length <= max) {
        return text
    }

    return `${text.slice(0, Math.max(0, max - 3))}...`
}

export function getSupportRecordTitle(resource, record) {
    if (!record) {
        return ''
    }

    switch (resource) {
        case 'messages':
            return record.subject || 'Customer enquiry'

        case 'faqs':
            return record.question || 'Untitled FAQ'

        case 'categories':
        case 'articles':
            return record.title || 'Untitled'

        default:
            return ''
    }
}

export function getSupportDeletionEligibility(
    resource,
    record,
) {
    if (!record) {
        return {
            allowed: false,
            reason: 'No record selected.',
        }
    }

    switch (resource) {
        case 'messages':
            return {
                allowed: false,
                reason: 'Original customer messages are protected.',
            }

        case 'faqs':
            return record.isPublished
                ? {
                    allowed: false,
                    reason: 'Unpublish the FAQ before deleting it.',
                }
                : {
                    allowed: true,
                    reason: '',
                }

        case 'categories':
            if (record.isActive) {
                return {
                    allowed: false,
                    reason: 'Deactivate the category before deleting it.',
                }
            }

            return {
                allowed: true,
                reason: 'The server will verify that the category contains no articles.',
            }

        case 'articles':
            if (
                record.status !== 'draft' ||
                record.publishedAt !== null ||
                String(record.viewCount) !== '0'
            ) {
                return {
                    allowed: false,
                    reason: 'Only unpublished drafts without recorded views can be deleted.',
                }
            }

            return {
                allowed: true,
                reason: '',
            }

        default:
            return {
                allowed: false,
                reason: 'Unsupported resource.',
            }
    }
}

export function getSupportErrorMessage(
    error,
    fallback = 'The support operation could not be completed.',
) {
    if (
        typeof error?.message === 'string' &&
        error.message.trim()
    ) {
        return error.message
    }

    return fallback
}

export function isSupportAbortError(error) {
    return (
        error?.name === 'AbortError' ||
        error?.code === 'ABORT_ERR'
    )
}

export function createSupportSlug(value) {
    return String(value ?? '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 128)
        .replace(/-+$/g, '')
}

export function arrayToSupportText(value) {
    return Array.isArray(value)
        ? value.join('\n')
        : ''
}

export function supportTextToArray(value) {
    if (Array.isArray(value)) {
        return value
            .map((item) => String(item).trim())
            .filter(Boolean)
    }

    return String(value ?? '')
        .split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean)
}