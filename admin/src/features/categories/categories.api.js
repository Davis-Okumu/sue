import api from '../../services/api.js'

function categoryId(value) {
    const id = String(value)

    if (
        !/^\d{1,20}$/.test(id)
        || BigInt(id) < 1n
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new Error('Invalid category identifier.')
    }

    return BigInt(id).toString()
}

function unwrapCategory(result) {
    const category = result?.category

    if (!category?.id) {
        throw new Error('Invalid category response.')
    }

    return category
}

export const categoriesApi = {
    async list(query, signal) {
        const result = await api.get('/categories', {
            query,
            signal,
        })

        if (
            !Array.isArray(result?.items)
            || !result.pagination
            || !Number.isSafeInteger(result.pagination.total)
            || result.pagination.total < 0
            || !Number.isSafeInteger(result.pagination.totalPages)
            || result.pagination.totalPages < 0
        ) {
            throw new Error('Invalid category listing response.')
        }

        return result
    },

    async get(id, signal) {
        return unwrapCategory(
            await api.get(
                `/categories/${categoryId(id)}`,
                { signal },
            ),
        )
    },

    async create(body) {
        return unwrapCategory(
            await api.post('/categories', body),
        )
    },

    async update(id, body) {
        return unwrapCategory(
            await api.patch(
                `/categories/${categoryId(id)}`,
                body,
            ),
        )
    },

    async changeStatus(id, isActive) {
        return unwrapCategory(
            await api.patch(
                `/categories/${categoryId(id)}/status`,
                { isActive },
            ),
        )
    },

    async remove(id) {
        const result = await api.delete(
            `/categories/${categoryId(id)}`,
        )

        if (
            result?.deleted !== true
            || String(result.id) !== categoryId(id)
        ) {
            throw new Error(
                'Deletion could not be confirmed. Refresh the category list.',
            )
        }

        return result
    },
}

export default categoriesApi