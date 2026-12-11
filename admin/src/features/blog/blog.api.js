import { api } from '../../services/api.js'
import { assertId } from './blog.validation.js'

function path(base, id) {
    return `${base}/${assertId(id)}`
}

function queryOf(input = {}) {
    return Object.fromEntries(
        Object.entries(input).filter(
            ([, value]) =>
                value !== '' &&
                value !== null &&
                value !== undefined,
        ),
    )
}

function object(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Unexpected blog API response.')
    }

    return data
}

function collection(data) {
    object(data)

    if (
        !Array.isArray(data.items) ||
        !data.pagination ||
        !Number.isSafeInteger(data.pagination.total) ||
        !Number.isSafeInteger(data.pagination.totalPages)
    ) {
        throw new Error('Invalid blog collection response.')
    }

    return data
}

export const blogApi = {
    async overview(signal) {
        const data = object(
            await api.get('/blog/overview', { signal }),
        )

        object(data.articles)
        object(data.categories)

        return data
    },

    async list(query, signal) {
        return collection(
            await api.get('/blog', {
                query: queryOf(query),
                signal,
            }),
        )
    },

    async get(id, signal) {
        return object(
            await api.get(path('/blog', id), { signal }),
        )
    },

    async create(body) {
        return object(await api.post('/blog', body))
    },

    async update(id, body) {
        return object(
            await api.patch(path('/blog', id), body),
        )
    },

    async status(id, body) {
        return object(
            await api.patch(`${path('/blog', id)}/status`, body),
        )
    },

    async featured(id, isFeatured) {
        return object(
            await api.patch(`${path('/blog', id)}/featured`, {
                isFeatured,
            }),
        )
    },
}

export const blogCategoriesApi = {
    async list(query, signal) {
        return collection(
            await api.get('/blog-categories', {
                query: queryOf(query),
                signal,
            }),
        )
    },

    async get(id, signal) {
        return object(
            await api.get(path('/blog-categories', id), { signal }),
        )
    },

    async create(body) {
        return object(
            await api.post('/blog-categories', body),
        )
    },

    async update(id, body) {
        return object(
            await api.patch(path('/blog-categories', id), body),
        )
    },

    async status(id, isActive) {
        return object(
            await api.patch(
                `${path('/blog-categories', id)}/status`,
                { isActive },
            ),
        )
    },

    async remove(id) {
        const result = object(
            await api.delete(path('/blog-categories', id)),
        )

        if (result.deleted !== true || String(result.id) !== String(id)) {
            throw new Error('Category deletion could not be verified.')
        }

        return result
    },
}

export default blogApi