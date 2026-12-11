import api from '../../services/api.js'

function bookId(value) {
    const id = String(value)

    if (
        !/^\d{1,20}$/.test(id)
        || BigInt(id) < 1n
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new Error('Invalid book identifier.')
    }

    return BigInt(id).toString()
}

function collection(result) {
    if (
        !Array.isArray(result?.items)
        || !result?.pagination
        || !Number.isSafeInteger(result.pagination.total)
        || result.pagination.total < 0
        || !Number.isSafeInteger(result.pagination.totalPages)
        || result.pagination.totalPages < 0
    ) {
        throw new Error('Invalid catalogue response.')
    }

    return result
}

function bookResult(result) {
    if (!result?.book?.id) {
        throw new Error('Invalid book response.')
    }

    return result.book
}

export const booksApi = {
    async list(query, signal) {
        return collection(
            await api.get('/books', { query, signal }),
        )
    },

    async get(id, signal) {
        return bookResult(
            await api.get(`/books/${bookId(id)}`, { signal }),
        )
    },

    async create(body) {
        return bookResult(
            await api.post('/books', body),
        )
    },

    async update(id, body) {
        return bookResult(
            await api.patch(`/books/${bookId(id)}`, body),
        )
    },

    async changeStatus(id, status) {
        return bookResult(
            await api.patch(
                `/books/${bookId(id)}/status`,
                { status },
            ),
        )
    },

    async changeFeatured(id, isFeatured) {
        return bookResult(
            await api.patch(
                `/books/${bookId(id)}/featured`,
                { isFeatured },
            ),
        )
    },

    async categories(signal) {
        const categories = new Map()
        let page = 1

        while (page <= 10001) {
            const result = collection(
                await api.get('/categories', {
                    query: {
                        page,
                        limit: 100,
                        sort: 'display_order',
                    },
                    signal,
                }),
            )

            for (const category of result.items) {
                categories.set(String(category.id), category)
            }

            if (!result.pagination.hasNextPage) {
                return [...categories.values()]
            }

            if (!result.items.length) {
                throw new Error('Incomplete category response.')
            }

            page += 1
        }

        throw new Error('Category pagination limit exceeded.')
    },
}

export default booksApi