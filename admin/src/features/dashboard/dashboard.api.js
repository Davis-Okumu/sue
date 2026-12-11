import api from '../../services/api.js'

const BASE = '/dashboard'

export const dashboardApi = Object.freeze({
    overview({ threshold = 5, signal } = {}) {
        return api.get(`${BASE}/overview`, {
            query: {
                lowStockThreshold: threshold,
            },
            signal,
        })
    },

    sales({ period = '30d', signal } = {}) {
        return api.get(`${BASE}/sales`, {
            query: { period },
            signal,
        })
    },

    recentOrders({ limit = 10, signal } = {}) {
        return api.get(`${BASE}/recent-orders`, {
            query: { limit },
            signal,
        })
    },

    topBooks({
        period = '30d',
        limit = 5,
        signal,
    } = {}) {
        return api.get(`${BASE}/top-books`, {
            query: { period, limit },
            signal,
        })
    },

    alerts({
        threshold = 5,
        limit = 10,
        signal,
    } = {}) {
        return api.get(`${BASE}/alerts`, {
            query: { threshold, limit },
            signal,
        })
    },
})

export default dashboardApi