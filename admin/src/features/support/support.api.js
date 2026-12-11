import { api } from '../../services/api.js'

/* =========================================================
   1. SUPPORT API CONSTANTS
========================================================= */

const BASE = '/support'

const MAX_UNSIGNED_BIGINT =
    18446744073709551615n

const IDENTIFIER_PATTERN =
    /^[1-9]\d{0,19}$/

const MESSAGE_STATUSES = Object.freeze([
    'new',
    'read',
    'resolved',
])

const ARTICLE_STATUSES = Object.freeze([
    'draft',
    'published',
    'archived',
])

const MESSAGE_TRANSITIONS = Object.freeze({
    new: Object.freeze(['read', 'resolved']),
    read: Object.freeze(['new', 'resolved']),
    resolved: Object.freeze(['read']),
})

const COMMON_QUERY_FIELDS = Object.freeze([
    'page',
    'limit',
    'search',
    'sort',
])

const QUERY_FIELDS = Object.freeze({
    messages: Object.freeze([
        ...COMMON_QUERY_FIELDS,
        'status',
        'category',
        'customerId',
    ]),

    faqs: Object.freeze([
        ...COMMON_QUERY_FIELDS,
        'category',
        'isPublished',
    ]),

    categories: Object.freeze([
        ...COMMON_QUERY_FIELDS,
        'isActive',
        'isFeatured',
    ]),

    articles: Object.freeze([
        ...COMMON_QUERY_FIELDS,
        'categoryId',
        'status',
        'isFeatured',
        'isPopular',
    ]),
})

const BOOLEAN_QUERY_FIELDS = new Set([
    'isPublished',
    'isActive',
    'isFeatured',
    'isPopular',
])

/* =========================================================
   2. IDENTIFIER VALIDATION
========================================================= */

export function assertSupportId(value) {
    if (
        typeof value !== 'string' &&
        typeof value !== 'number' &&
        typeof value !== 'bigint'
    ) {
        throw new Error('Invalid support identifier.')
    }

    if (
        typeof value === 'number' &&
        !Number.isSafeInteger(value)
    ) {
        throw new Error(
            'Large support identifiers must be strings.',
        )
    }

    const id = String(value).trim()

    if (
        !IDENTIFIER_PATTERN.test(id) ||
        BigInt(id) > MAX_UNSIGNED_BIGINT
    ) {
        throw new Error('Invalid support identifier.')
    }

    return id
}

/* =========================================================
   3. OBJECT VALIDATION
========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function assertObject(value, label = 'response') {
    if (!isObject(value)) {
        throw new Error(
            `Invalid support ${label}.`,
        )
    }

    return value
}

function assertBody(body) {
    assertObject(body, 'request body')

    if (Object.keys(body).length === 0) {
        throw new Error(
            'At least one support field is required.',
        )
    }

    return body
}

/* =========================================================
   4. QUERY VALIDATION
========================================================= */

function integerQuery(value, min, max, label) {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        throw new Error(`Invalid ${label}.`)
    }

    if (!/^\d+$/.test(String(value))) {
        throw new Error(`Invalid ${label}.`)
    }

    const result = Number(value)

    if (
        !Number.isSafeInteger(result) ||
        result < min ||
        result > max
    ) {
        throw new Error(`Invalid ${label}.`)
    }

    return result
}

function booleanQuery(value, field) {
    if (value === true || value === 'true') {
        return 'true'
    }

    if (value === false || value === 'false') {
        return 'false'
    }

    throw new Error(`Invalid ${field} filter.`)
}

function textQuery(value, max, field) {
    if (typeof value !== 'string') {
        throw new Error(`Invalid ${field} filter.`)
    }

    const text = value.trim()

    if (text.length > max) {
        throw new Error(`Invalid ${field} filter.`)
    }

    return text
}

function enumValue(value, allowed, field) {
    if (!allowed.includes(value)) {
        throw new Error(`Invalid ${field}.`)
    }

    return value
}

function buildQuery(resource, filters = {}) {
    assertObject(filters, 'filters')

    const allowed = QUERY_FIELDS[resource]

    if (!allowed) {
        throw new Error(
            'Invalid support query resource.',
        )
    }

    const query = {}

    for (const [key, value] of Object.entries(filters)) {
        if (
            value === undefined ||
            value === null ||
            value === ''
        ) {
            continue
        }

        if (!allowed.includes(key)) {
            throw new Error(
                `Unsupported ${resource} filter: ${key}.`,
            )
        }

        if (key === 'page') {
            query.page = integerQuery(
                value,
                1,
                100000,
                'page',
            )

            continue
        }

        if (key === 'limit') {
            query.limit = integerQuery(
                value,
                1,
                100,
                'limit',
            )

            continue
        }

        if (key === 'search') {
            const search = textQuery(
                value,
                200,
                key,
            )

            if (search) {
                query.search = search
            }

            continue
        }

        if (key === 'sort') {
            query.sort = enumValue(
                value,
                ['newest', 'oldest'],
                'sort order',
            )

            continue
        }

        if (key === 'category') {
            const category = textQuery(
                value,
                150,
                key,
            )

            if (category) {
                query.category = category
            }

            continue
        }

        if (
            key === 'customerId' ||
            key === 'categoryId'
        ) {
            query[key] = assertSupportId(value)
            continue
        }

        if (BOOLEAN_QUERY_FIELDS.has(key)) {
            query[key] = booleanQuery(value, key)
            continue
        }

        if (key === 'status') {
            query.status = enumValue(
                value,
                resource === 'messages'
                    ? MESSAGE_STATUSES
                    : ARTICLE_STATUSES,
                'status',
            )
        }
    }

    return query
}

/* =========================================================
   5. RESOURCE PATHS
========================================================= */

function resourcePath(resource, id) {
    if (!Object.hasOwn(QUERY_FIELDS, resource)) {
        throw new Error(
            'Unsupported support resource.',
        )
    }

    const path = `${BASE}/${resource}`

    if (id === undefined) {
        return path
    }

    return `${path}/${assertSupportId(id)}`
}

function recordPath(resource, id) {
    return resourcePath(
        resource,
        assertSupportId(id),
    )
}

/* =========================================================
   6. RESPONSE VALIDATION
========================================================= */

function nonNegativeInteger(value, field) {
    if (
        !Number.isSafeInteger(value) ||
        value < 0
    ) {
        throw new Error(
            `Invalid support response field: ${field}.`,
        )
    }

    return value
}

function validateRecord(data, expectedId) {
    assertObject(data)

    if (typeof data.id !== 'string') {
        throw new Error(
            'Invalid support response identifier.',
        )
    }

    const id = assertSupportId(data.id)

    if (
        expectedId !== undefined &&
        id !== assertSupportId(expectedId)
    ) {
        throw new Error(
            'Support response identifier mismatch.',
        )
    }

    return data
}

function validateCollection(data) {
    assertObject(data)

    if (!Array.isArray(data.items)) {
        throw new Error(
            'Invalid support collection response.',
        )
    }

    const pagination = assertObject(
        data.pagination,
        'pagination',
    )

    nonNegativeInteger(
        pagination.page,
        'pagination.page',
    )

    nonNegativeInteger(
        pagination.limit,
        'pagination.limit',
    )

    nonNegativeInteger(
        pagination.total,
        'pagination.total',
    )

    nonNegativeInteger(
        pagination.totalPages,
        'pagination.totalPages',
    )

    if (
        pagination.page < 1 ||
        pagination.page > 100000 ||
        pagination.limit < 1 ||
        pagination.limit > 100
    ) {
        throw new Error(
            'Invalid support pagination bounds.',
        )
    }

    if (
        pagination.totalPages !==
        Math.ceil(
            pagination.total / pagination.limit,
        )
    ) {
        throw new Error(
            'Inconsistent support pagination response.',
        )
    }

    for (const item of data.items) {
        validateRecord(item)
    }

    return data
}

function validateOverview(data) {
    assertObject(data)

    const fields = {
        messages: [
            'total',
            'new',
            'read',
            'resolved',
        ],

        faqs: [
            'total',
            'published',
            'unpublished',
        ],

        categories: [
            'total',
            'active',
            'featured',
        ],

        articles: [
            'total',
            'drafts',
            'published',
            'archived',
            'publiclyVisible',
        ],
    }

    for (
        const [resource, keys]
        of Object.entries(fields)
    ) {
        const group = assertObject(
            data[resource],
            `${resource} overview`,
        )

        for (const key of keys) {
            nonNegativeInteger(
                group[key],
                `${resource}.${key}`,
            )
        }
    }

    if (
        typeof data.articles.totalViews !== 'string' ||
        !/^\d+$/.test(data.articles.totalViews)
    ) {
        throw new Error(
            'Invalid support article view count.',
        )
    }

    return data
}

function validateDeletion(data, id) {
    validateRecord(data, id)

    if (data.deleted !== true) {
        throw new Error(
            'Support deletion was not confirmed.',
        )
    }

    return data
}

/* =========================================================
   7. SHARED RESOURCE REQUESTS
========================================================= */

async function listRecords(
    resource,
    filters = {},
    signal,
) {
    const data = await api.get(
        resourcePath(resource),
        {
            query: buildQuery(resource, filters),
            signal,
        },
    )

    return validateCollection(data)
}

async function getRecord(resource, id, signal) {
    const data = await api.get(
        recordPath(resource, id),
        { signal },
    )

    return validateRecord(data, id)
}

async function createRecord(resource, body, signal) {
    const data = await api.post(
        resourcePath(resource),
        assertBody(body),
        { signal },
    )

    return validateRecord(data)
}

async function updateRecord(
    resource,
    id,
    body,
    signal,
) {
    const data = await api.patch(
        recordPath(resource, id),
        assertBody(body),
        { signal },
    )

    return validateRecord(data, id)
}

async function deleteRecord(resource, id, signal) {
    const data = await api.delete(
        recordPath(resource, id),
        { signal },
    )

    return validateDeletion(data, id)
}

/* =========================================================
   8. CUSTOMER MESSAGES API

   Original customer messages are protected.
   Only listing, viewing and status changes are exposed.
========================================================= */

export const supportMessagesApi = Object.freeze({
    list(filters = {}, signal) {
        return listRecords(
            'messages',
            filters,
            signal,
        )
    },

    get(id, signal) {
        return getRecord(
            'messages',
            id,
            signal,
        )
    },

    async status(id, body, signal) {
        assertObject(body, 'message status body')

        const status = enumValue(
            body.status,
            MESSAGE_STATUSES,
            'message status',
        )

        const expectedStatus = enumValue(
            body.expectedStatus,
            MESSAGE_STATUSES,
            'expected message status',
        )

        if (
            status !== expectedStatus &&
            !MESSAGE_TRANSITIONS[
                expectedStatus
            ].includes(status)
        ) {
            throw new Error(
                'Invalid message status transition.',
            )
        }

        const data = await api.patch(
            `${recordPath('messages', id)}/status`,
            {
                status,
                expectedStatus,
            },
            { signal },
        )

        return validateRecord(data, id)
    },
})

/* =========================================================
   9. FREQUENTLY ASKED QUESTIONS API
========================================================= */

export const supportFaqsApi = Object.freeze({
    list(filters = {}, signal) {
        return listRecords(
            'faqs',
            filters,
            signal,
        )
    },

    get(id, signal) {
        return getRecord(
            'faqs',
            id,
            signal,
        )
    },

    create(body, signal) {
        return createRecord(
            'faqs',
            body,
            signal,
        )
    },

    update(id, body, signal) {
        return updateRecord(
            'faqs',
            id,
            body,
            signal,
        )
    },

    remove(id, signal) {
        return deleteRecord(
            'faqs',
            id,
            signal,
        )
    },
})

/* =========================================================
   10. SUPPORT CATEGORIES API
========================================================= */

export const supportCategoriesApi = Object.freeze({
    list(filters = {}, signal) {
        return listRecords(
            'categories',
            filters,
            signal,
        )
    },

    get(id, signal) {
        return getRecord(
            'categories',
            id,
            signal,
        )
    },

    create(body, signal) {
        return createRecord(
            'categories',
            body,
            signal,
        )
    },

    update(id, body, signal) {
        return updateRecord(
            'categories',
            id,
            body,
            signal,
        )
    },

    remove(id, signal) {
        return deleteRecord(
            'categories',
            id,
            signal,
        )
    },
})

/* =========================================================
   11. KNOWLEDGE BASE ARTICLES API
========================================================= */

export const supportArticlesApi = Object.freeze({
    list(filters = {}, signal) {
        return listRecords(
            'articles',
            filters,
            signal,
        )
    },

    get(id, signal) {
        return getRecord(
            'articles',
            id,
            signal,
        )
    },

    create(body, signal) {
        return createRecord(
            'articles',
            body,
            signal,
        )
    },

    update(id, body, signal) {
        return updateRecord(
            'articles',
            id,
            body,
            signal,
        )
    },

    async status(id, status, signal) {
        const value = enumValue(
            status,
            ARTICLE_STATUSES,
            'article status',
        )

        const data = await api.patch(
            `${recordPath('articles', id)}/status`,
            { status: value },
            { signal },
        )

        return validateRecord(data, id)
    },

    remove(id, signal) {
        return deleteRecord(
            'articles',
            id,
            signal,
        )
    },
})

/* =========================================================
   12. SUPPORT OVERVIEW AND CENTRAL API
========================================================= */

export const supportApi = Object.freeze({
    async overview(signal) {
        const data = await api.get(
            `${BASE}/overview`,
            { signal },
        )

        return validateOverview(data)
    },

    messages: supportMessagesApi,

    faqs: supportFaqsApi,

    categories: supportCategoriesApi,

    articles: supportArticlesApi,
})

export default supportApi