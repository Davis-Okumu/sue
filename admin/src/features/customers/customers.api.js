import api from '../../services/api.js'

import {
    assertCustomerId,
    buildPagination,
    buildCustomerQuery,
    buildStatusPayload,
} from './customers.validation.js'

function customerPath(id) {
    return `/customers/${assertCustomerId(id)}`
}

export const customersApi = Object.freeze({
    overview(signal) {
        return api.get('/customers/overview', { signal })
    },

    list(filters, page, limit, signal) {
        return api.get('/customers', {
            query: buildCustomerQuery(filters, page, limit),
            signal,
        })
    },

    details(id, signal) {
        return api.get(customerPath(id), { signal })
    },

    orders(id, page, limit, signal) {
        return api.get(`${customerPath(id)}/orders`, {
            query: buildPagination(page, limit),
            signal,
        })
    },

    payments(id, page, limit, signal) {
        return api.get(`${customerPath(id)}/payments`, {
            query: buildPagination(page, limit),
            signal,
        })
    },

    registrations(id, page, limit, signal) {
        return api.get(`${customerPath(id)}/registrations`, {
            query: buildPagination(page, limit),
            signal,
        })
    },

    changeStatus(id, status, expectedStatus) {
        return api.patch(
            `${customerPath(id)}/status`,
            buildStatusPayload(status, expectedStatus),
        )
    },
})

export default customersApi