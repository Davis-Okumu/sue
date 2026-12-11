import { api } from '../../services/api.js'

import {
    assertAccountId,
    normalizeAccountQuery,
    buildProfilePayload,
    buildAdministratorPayload,
    buildStatusPayload,
    validateCurrentPassword,
} from './account.validation.js'

const BASE = '/account'

export const accountApi = Object.freeze({
    overview(signal) {
        return api.get(`${BASE}/overview`, { signal })
    },

    updateProfile(form) {
        return api.patch(
            `${BASE}/profile`,
            buildProfilePayload(form),
        )
    },

    sessions(filters = {}, signal) {
        return api.get(`${BASE}/sessions`, {
            query: normalizeAccountQuery({
                page: filters.page,
                limit: filters.limit,
            }),
            signal,
        })
    },

    revokeSession(id, currentPassword) {
        return api.post(
            `${BASE}/sessions/${assertAccountId(id)}/revoke`,
            {
                currentPassword:
                    validateCurrentPassword(currentPassword),
            },
        )
    },

    revokeOtherSessions(currentPassword) {
        return api.post(
            `${BASE}/sessions/revoke-others`,
            {
                currentPassword:
                    validateCurrentPassword(currentPassword),
            },
        )
    },

    activity(filters = {}, signal) {
        return api.get(`${BASE}/activity`, {
            query: normalizeAccountQuery({
                page: filters.page,
                limit: filters.limit,
            }),
            signal,
        })
    },

    administrators(filters = {}, signal) {
        return api.get(`${BASE}/administrators`, {
            query: normalizeAccountQuery(filters),
            signal,
        })
    },

    administrator(id, signal) {
        return api.get(
            `${BASE}/administrators/${assertAccountId(id)}`,
            { signal },
        )
    },

    createAdministrator(form) {
        return api.post(
            `${BASE}/administrators`,
            buildAdministratorPayload(form),
        )
    },

    changeAdministratorStatus(
        administrator,
        status,
        currentPassword,
    ) {
        return api.patch(
            `${BASE}/administrators/${assertAccountId(administrator.id)}/status`,
            buildStatusPayload(
                administrator,
                status,
                currentPassword,
            ),
        )
    },
})

export default accountApi
