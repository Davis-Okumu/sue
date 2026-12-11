import { api } from '../../services/api.js'

const BASE = '/coupons'

function queryOf(filters = {}) {
    return Object.fromEntries(
        Object.entries(filters).filter(
            ([, value]) => value !== '' && value !== null && value !== undefined,
        ),
    )
}

function couponPath(id) {
    const value = String(id ?? '').trim()
    if (!/^[1-9]\d*$/.test(value)) {
        throw new Error('Invalid coupon identifier.')
    }
    return `${BASE}/${value}`
}

export const couponsApi = {
    overview: (signal) =>
        api.get(`${BASE}/overview`, { signal }),

    list: (filters, signal) =>
        api.get(BASE, { query: queryOf(filters), signal }),

    get: (id, signal) =>
        api.get(couponPath(id), { signal }),

    create: (body) =>
        api.post(BASE, body),

    update: (id, body) =>
        api.patch(couponPath(id), body),

    status: (id, isActive) =>
        api.patch(`${couponPath(id)}/status`, { isActive }),

    remove: (id) =>
        api.delete(couponPath(id)),

    orders: (id, filters, signal) =>
        api.get(`${couponPath(id)}/orders`, {
            query: queryOf(filters),
            signal,
        }),
}

export default couponsApi