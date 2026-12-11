import api from '../../services/api.js'

import {
    buildPaymentQuery,
    buildOverviewQuery,
    isPaymentId,
} from './payments.utils.js'

function paymentPath(id) {
    if (!isPaymentId(id)) {
        throw new Error('Invalid payment identifier.')
    }

    return `/payments/${encodeURIComponent(id)}`
}

export function getPaymentsOverview(filters, signal) {
    return api.get('/payments/overview', {
        query: buildOverviewQuery(filters),
        signal,
    })
}

export function listPayments(filters, page, limit, signal) {
    return api.get('/payments', {
        query: buildPaymentQuery(filters, page, limit),
        signal,
    })
}

export function listRefundedPayments(filters, page, limit, signal) {
    return api.get('/payments/refunds', {
        query: buildPaymentQuery(
            filters,
            page,
            limit,
            true,
        ),
        signal,
    })
}

export function getPaymentDetails(id, signal) {
    return api.get(paymentPath(id), { signal })
}

/*
 * Financial mutations are intentionally omitted.
 *
 * The current backend does not support verified
 * refund execution or live reconciliation.
 */

export const paymentsApi = Object.freeze({
    overview: getPaymentsOverview,
    list: listPayments,
    refunds: listRefundedPayments,
    details: getPaymentDetails,
})

export default paymentsApi