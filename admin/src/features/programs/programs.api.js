import api from '../../services/api.js'

import {
    validateProgramId,
    PROGRAM_STATUSES,
} from './programs.validation.js'

function path(id) {
    return `/programs/${validateProgramId(id)}`
}

function program(data) {
    if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data)
    ) {
        throw new Error('Invalid program response.')
    }

    validateProgramId(data.id)

    return data
}

function cleanQuery(query = {}) {
    return Object.fromEntries(
        Object.entries(query).filter(
            ([, value]) =>
                value !== '' &&
                value !== null &&
                value !== undefined
        )
    )
}

export const programsApi = {
    overview(signal) {
        return api.get('/programs/overview', { signal })
    },

    async list(query, signal) {
        const data = await api.get('/programs', {
            query: cleanQuery(query),
            signal,
        })

        if (
            !Array.isArray(data?.items) ||
            !Number.isSafeInteger(data?.pagination?.total)
        ) {
            throw new Error('Invalid programs directory response.')
        }

        return data
    },

    async get(id, signal) {
        return program(await api.get(path(id), { signal }))
    },

    async create(body) {
        return program(await api.post('/programs', body))
    },

    async update(id, body) {
        return program(await api.patch(path(id), body))
    },

    async changeStatus(id, status) {
        if (!PROGRAM_STATUSES.includes(status)) {
            throw new Error('Invalid program status.')
        }

        return program(
            await api.patch(`${path(id)}/status`, { status })
        )
    },

    async changeFeatured(id, isFeatured) {
        if (typeof isFeatured !== 'boolean') {
            throw new Error('Invalid featured status.')
        }

        return program(
            await api.patch(`${path(id)}/featured`, { isFeatured })
        )
    },

    async changeRegistration(id, registrationOpen) {
        if (typeof registrationOpen !== 'boolean') {
            throw new Error('Invalid registration status.')
        }

        return program(
            await api.patch(`${path(id)}/registration`, {
                registrationOpen,
            })
        )
    },
}

export default programsApi
