import { api } from '../../../services/api.js';

import {
    assertMarketingId,
    assertMarketingPayload,
    assertMarketingOperation,
    normalizeMarketingQuery,
    getMarketingRestrictions,
} from './marketing.utils.js';

const BASE = '/newsletter';

function resourcePath(resource, id, suffix = '') {
    return `${BASE}/${resource}/${assertMarketingId(id)}${suffix}`;
}

function requestOptions(signal) {
    return { signal };
}

function listOptions(query, signal) {
    return {
        query: normalizeMarketingQuery(query),
        signal,
    };
}

export const marketingCampaignsApi = Object.freeze({
    list(query = {}, signal) {
        return api.get(
            `${BASE}/campaigns`,
            listOptions(query, signal),
        );
    },

    get(id, signal) {
        return api.get(
            resourcePath('campaigns', id),
            requestOptions(signal),
        );
    },

    create(payload, signal) {
        return api.post(
            `${BASE}/campaigns`,
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    update(id, payload, signal) {
        return api.patch(
            resourcePath('campaigns', id),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    duplicate(id, payload, signal) {
        return api.post(
            resourcePath('campaigns', id, '/duplicate'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    preview(id, signal) {
        return api.get(
            resourcePath('campaigns', id, '/preview'),
            requestOptions(signal),
        );
    },

    cancel(id, payload, signal) {
        return api.post(
            resourcePath('campaigns', id, '/cancel'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    approve(id, payload, signal) {
        assertMarketingOperation('campaignApproval');

        return api.post(
            resourcePath('campaigns', id, '/approve'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    schedule(id, payload, signal) {
        assertMarketingOperation('campaignScheduling');

        return api.post(
            resourcePath('campaigns', id, '/schedule'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    send(id, payload, signal) {
        assertMarketingOperation('campaignDelivery');

        return api.post(
            resourcePath('campaigns', id, '/send'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    test(id, payload, signal) {
        assertMarketingOperation('testEmail');

        return api.post(
            resourcePath('campaigns', id, '/test'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    recipients(id, query = {}, signal) {
        return api.get(
            resourcePath('campaigns', id, '/recipients'),
            listOptions(query, signal),
        );
    },

    analytics(id, signal) {
        return api.get(
            resourcePath('campaigns', id, '/analytics'),
            requestOptions(signal),
        );
    },
});

export const marketingTemplatesApi = Object.freeze({
    list(query = {}, signal) {
        return api.get(
            `${BASE}/templates`,
            listOptions(query, signal),
        );
    },

    get(id, signal) {
        return api.get(
            resourcePath('templates', id),
            requestOptions(signal),
        );
    },

    create(payload, signal) {
        return api.post(
            `${BASE}/templates`,
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    update(id, payload, signal) {
        return api.patch(
            resourcePath('templates', id),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    createDraft(id, payload, signal) {
        return api.post(
            resourcePath('templates', id, '/draft'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    updateDraft(id, payload, signal) {
        return api.patch(
            resourcePath('templates', id, '/draft'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    preview(id, query = {}, signal) {
        return api.get(
            resourcePath('templates', id, '/preview'),
            listOptions(query, signal),
        );
    },

    publish(id, payload, signal) {
        return api.post(
            resourcePath('templates', id, '/publish'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    duplicate(id, payload, signal) {
        return api.post(
            resourcePath('templates', id, '/duplicate'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    archive(id, payload, signal) {
        return api.post(
            resourcePath('templates', id, '/archive'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },
});

export const marketingAudiencesApi = Object.freeze({
    list(query = {}, signal) {
        return api.get(
            `${BASE}/segments`,
            listOptions(query, signal),
        );
    },

    get(id, signal) {
        return api.get(
            resourcePath('segments', id),
            requestOptions(signal),
        );
    },

    create(payload, signal) {
        return api.post(
            `${BASE}/segments`,
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    update(id, payload, signal) {
        return api.patch(
            resourcePath('segments', id),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    activate(id, payload, signal) {
        return api.post(
            resourcePath('segments', id, '/activate'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    archive(id, payload, signal) {
        return api.post(
            resourcePath('segments', id, '/archive'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    members(id, query = {}, signal) {
        return api.get(
            resourcePath('segments', id, '/members'),
            listOptions(query, signal),
        );
    },

    addMembers(id, payload, signal) {
        return api.post(
            resourcePath('segments', id, '/members'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    removeMembers(id, payload, signal) {
        return api.post(
            resourcePath('segments', id, '/members/remove'),
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },

    preview(payload, signal) {
        return api.post(
            `${BASE}/audiences/preview`,
            assertMarketingPayload(payload),
            requestOptions(signal),
        );
    },
});

export const marketingApi = Object.freeze({
    campaigns: marketingCampaignsApi,
    templates: marketingTemplatesApi,
    audiences: marketingAudiencesApi,

    operations: Object.freeze({
        getLocalRestrictions: getMarketingRestrictions,
    }),
});

export default marketingApi;