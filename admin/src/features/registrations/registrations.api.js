import api from '../../services/api.js'

import {
    buildRegistrationQuery,
    validateId,
    validatePagination,
    validateAction,
} from './registrations.validation.js'

const BASE = '/program-registrations'

function objectResponse(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Unexpected registration API response.')
    }

    return data
}

function paginatedResponse(data) {
    objectResponse(data)

    if (
        !Array.isArray(data.items) ||
        !data.pagination ||
        !Number.isSafeInteger(data.pagination.total) ||
        data.pagination.total < 0 ||
        !Number.isSafeInteger(data.pagination.totalPages) ||
        data.pagination.totalPages < 0
    ) {
        throw new Error('Invalid paginated registration response.')
    }

    return data
}

export const registrationsApi = {
    async overview(programId, signal) {
        const query = programId
            ? { programId: validateId(programId) }
            : {}

        return objectResponse(
            await api.get(`${BASE}/overview`, { query, signal }),
        )
    },

    async list(filters, signal) {
        return paginatedResponse(
            await api.get(BASE, {
                query: buildRegistrationQuery(filters),
                signal,
            }),
        )
    },

    async get(id, signal) {
        const data = objectResponse(
            await api.get(`${BASE}/${validateId(id)}`, { signal }),
        )

        if (data.id !== id || !data.customer || !data.program) {
            throw new Error('Invalid registration details.')
        }

        return data
    },

    async payments(id, page = 1, limit = 25, signal) {
        const data = paginatedResponse(
            await api.get(`${BASE}/${validateId(id)}/payments`, {
                query: validatePagination(page, limit),
                signal,
            }),
        )

        if (data.registrationId !== id) {
            throw new Error('Unexpected payment history identity.')
        }

        return data
    },

    async transition(id, action) {
        const data = objectResponse(
            await api.patch(
                `${BASE}/${validateId(id)}/${validateAction(action)}`,
                {},
            ),
        )

        if (
            data.registration?.id !== id ||
            typeof data.changed !== 'boolean'
        ) {
            throw new Error('Registration action outcome could not be verified.')
        }

        return data
    },

    async programs(page = 1, signal) {
        return paginatedResponse(
            await api.get('/programs', {
                query: {
                    page,
                    limit: 25,
                    sort: 'title_asc',
                },
                signal,
            }),
        )
    },
}

export default registrationsApi
