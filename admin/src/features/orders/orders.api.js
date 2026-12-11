import api from '../../services/api.js'

const BASE = '/orders'

function orderPath(id) {
    const value = String(id ?? '')

    if (
        !/^[1-9]\d{0,19}$/.test(value) ||
        BigInt(value) > 18446744073709551615n
    ) {
        throw new Error('Invalid order identifier.')
    }

    return `${BASE}/${value}`
}

export function getOrdersOverview(options = {}) {
    return api.get(`${BASE}/overview`, options)
}

export function listOrders(query = {}, options = {}) {
    return api.get(BASE, {
        ...options,
        query,
    })
}

export function getOrder(id, options = {}) {
    return api.get(orderPath(id), options)
}

export function getOrderPayments(id, options = {}) {
    return api.get(`${orderPath(id)}/payments`, options)
}

export function getOrderInventory(id, options = {}) {
    return api.get(`${orderPath(id)}/inventory`, options)
}

// Administrative mutations are intentionally excluded.
// The current backend rejects status changes, cancellation,
// fulfilment and unverified settlement operations.

export const ordersApi = Object.freeze({
    overview: getOrdersOverview,
    list: listOrders,
    get: getOrder,
    payments: getOrderPayments,
    inventory: getOrderInventory,
})

export default ordersApi
