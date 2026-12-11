import { api } from '../../services/api.js'

import {
    assertSection,
    validateConfiguration,
    validateSectionRecord,
    buildSettingsPayload,
} from './settings.validation.js'

const BASE = '/settings/configuration'

export const settingsApi = Object.freeze({
    overview(signal) {
        return api.get('/settings/overview', { signal })
    },

    async configuration(signal) {
        return validateConfiguration(
            await api.get(BASE, { signal }),
        )
    },

    async section(section, signal) {
        assertSection(section)

        return validateSectionRecord(
            await api.get(`${BASE}/${section}`, { signal }),
            section,
        )
    },

    async update(section, values, revision, reason) {
        const payload = buildSettingsPayload(
            section,
            values,
            revision,
            reason,
        )

        const result = await api.patch(
            `${BASE}/${section}`,
            payload,
        )

        return validateSectionRecord(result, section)
    },

    async history(filters = {}, signal) {
        const page = filters.page ?? 1
        const limit = filters.limit ?? 25

        if (
            !Number.isInteger(page) ||
            page < 1 ||
            page > 10000 ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100
        ) {
            throw new Error('Invalid history pagination.')
        }

        const query = { page, limit }

        if (filters.section) {
            query.section = assertSection(filters.section)
        }

        const result = await api.get(
            `${BASE}/history`,
            { query, signal },
        )

        if (
            !Array.isArray(result?.items) ||
            !result.pagination ||
            !Number.isSafeInteger(result.pagination.total) ||
            result.pagination.total < 0
        ) {
            throw new Error('Invalid settings history response.')
        }

        return result
    },
})

export default settingsApi
