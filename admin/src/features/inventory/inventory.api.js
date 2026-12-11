import api from '../../services/api.js'

function cleanQuery(query = {}) {
    return Object.fromEntries(
        Object.entries(query).filter(
            ([, value]) =>
                value !== undefined &&
                value !== null &&
                value !== '',
        ),
    )
}

function bookPath(bookId) {
    const id = String(bookId)

    if (
        !/^[1-9]\d{0,19}$/.test(id) ||
        BigInt(id) > 18446744073709551615n
    ) {
        throw new Error('Invalid book identifier.')
    }

    return `/inventory/${id}`
}

export const inventoryApi = Object.freeze({
    overview(query = {}, options = {}) {
        return api.get('/inventory/overview', {
            ...options,
            query: cleanQuery(query),
        })
    },

    list(query = {}, options = {}) {
        return api.get('/inventory', {
            ...options,
            query: cleanQuery(query),
        })
    },

    detail(bookId, options = {}) {
        return api.get(bookPath(bookId), options)
    },

    movements(query = {}, options = {}) {
        return api.get('/inventory/movements', {
            ...options,
            query: cleanQuery(query),
        })
    },

    bookMovements(bookId, query = {}, options = {}) {
        return api.get(`${bookPath(bookId)}/movements`, {
            ...options,
            query: cleanQuery(query),
        })
    },

    reservations(query = {}, options = {}) {
        return api.get('/inventory/reservations', {
            ...options,
            query: cleanQuery(query),
        })
    },

    restock(bookId, body, options = {}) {
        return api.post(`${bookPath(bookId)}/restock`, body, options)
    },

    adjust(bookId, body, options = {}) {
        return api.post(`${bookPath(bookId)}/adjust`, body, options)
    },
})

export default inventoryApi
