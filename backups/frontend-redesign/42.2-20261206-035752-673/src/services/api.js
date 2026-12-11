
/* =========================================================
   SUE - Books, Wellness & Growth
   Centralized API Client
   File: src/services/api.js
   ========================================================= */

import axios from 'axios'

import {
    apiConfig,
} from '../config/env.js'

/* =========================================================
   API CONFIGURATION
   ========================================================= */

export const API_BASE_URL =
    apiConfig.baseUrl

export const USE_MOCK_DATA =
    apiConfig.useMockData

export const REQUEST_TIMEOUT =
    apiConfig.timeout

export const API_WITH_CREDENTIALS =
    apiConfig.withCredentials

/* =========================================================
   API ERROR
   ========================================================= */

export class ApiError extends Error {
    constructor(message, options = {}) {
        super(message)

        this.name = 'ApiError'

        this.status =
            options.status ?? null

        this.code =
            options.code || 'API_ERROR'

        this.details =
            options.details ?? null

        this.requestId =
            options.requestId ?? null
    }
}

/* =========================================================
   AXIOS INSTANCE
   ========================================================= */

const api = axios.create({
    baseURL: API_BASE_URL,

    timeout: REQUEST_TIMEOUT,

    withCredentials: API_WITH_CREDENTIALS,

    headers: {
        Accept: 'application/json',
    },
})

/* =========================================================
   RESPONSE INTERCEPTOR
   ========================================================= */

api.interceptors.response.use(
    (response) => response,

    (error) => {
        if (axios.isCancel(error)) {
            return Promise.reject(error)
        }

        const response = error.response

        const payload = response?.data

        const errorPayload = payload?.error

        const status =
            response?.status ?? null

        const code =
            errorPayload?.code ||
            payload?.code ||
            error.code ||
            'API_ERROR'

        let message =
            errorPayload?.message ||
            payload?.message

        if (
            typeof message !== 'string' ||
            !message
        ) {
            if (
                code === 'ECONNABORTED' ||
                code === 'ETIMEDOUT'
            ) {
                message =
                    'The request timed out. Please try again.'
            } else if (status === 401) {
                message =
                    'Please sign in to continue.'
            } else if (status === 403) {
                message =
                    'You do not have permission to perform this action.'
            } else if (status === 404) {
                message =
                    'The requested resource could not be found.'
            } else if (status === 429) {
                message =
                    'Too many requests. Please try again shortly.'
            } else if (status >= 500) {
                message =
                    'The server is temporarily unavailable.'
            } else if (!response) {
                message =
                    'Unable to connect. Please check your connection.'
            } else {
                message =
                    'Something went wrong. Please try again.'
            }
        }

        return Promise.reject(
            new ApiError(message, {
                status,

                code,

                details:
                    errorPayload?.details ||
                    payload?.details ||
                    null,

                requestId:
                    payload?.requestId ||
                    response?.headers?.['x-request-id'] ||
                    null,
            })
        )
    }
)

/* =========================================================
   RESPONSE NORMALIZATION
   ========================================================= */

export function unwrapApiResponse(payload) {
    if (
        payload &&
        typeof payload === 'object' &&
        !Array.isArray(payload) &&
        Object.prototype.hasOwnProperty.call(
            payload,
            'success'
        )
    ) {
        if (payload.success === false) {
            throw new ApiError(
                payload.error?.message ||
                payload.message ||
                'The request was unsuccessful.',
                {
                    code:
                        payload.error?.code ||
                        payload.code ||
                        'REQUEST_FAILED',

                    details:
                        payload.error?.details ||
                        null,

                    requestId:
                        payload.requestId ||
                        null,
                }
            )
        }

        return payload.data ?? null
    }

    return payload
}

/* =========================================================
   ENDPOINT VALIDATION
   ========================================================= */

function validateEndpoint(endpoint) {
    if (
        typeof endpoint !== 'string' ||
        !endpoint.startsWith('/') ||
        endpoint.startsWith('//') ||
        endpoint.includes('\\') ||
        Array.from(endpoint).some(
            (character) =>
                character.charCodeAt(0) < 32 ||
                character.charCodeAt(0) === 127
        )
    ) {
        throw new ApiError(
            'An invalid API endpoint was supplied.',
            {
                code: 'INVALID_API_ENDPOINT',
            }
        )
    }

    return endpoint
}

/* =========================================================
   REQUEST HELPER
   ========================================================= */

export async function apiRequest(
    endpoint,
    options = {}
) {
    const {
        method = 'GET',
        params,
        data,
        headers,
        signal,
        ...remainingOptions
    } = options

    const response = await api.request({
        ...remainingOptions,

        baseURL: API_BASE_URL,

        url: validateEndpoint(endpoint),

        method,

        params,

        data,

        headers,

        signal,
    })

    return unwrapApiResponse(
        response.data
    )
}

/* =========================================================
   HTTP METHOD HELPERS
   ========================================================= */

export function apiGet(
    endpoint,
    options = {}
) {
    return apiRequest(endpoint, {
        ...options,

        method: 'GET',
    })
}

export function apiPost(
    endpoint,
    data,
    options = {}
) {
    return apiRequest(endpoint, {
        ...options,

        method: 'POST',

        data,
    })
}

export function apiPut(
    endpoint,
    data,
    options = {}
) {
    return apiRequest(endpoint, {
        ...options,

        method: 'PUT',

        data,
    })
}

export function apiPatch(
    endpoint,
    data,
    options = {}
) {
    return apiRequest(endpoint, {
        ...options,

        method: 'PATCH',

        data,
    })
}

export function apiDelete(
    endpoint,
    options = {}
) {
    return apiRequest(endpoint, {
        ...options,

        method: 'DELETE',
    })
}

/* =========================================================
   REQUEST CANCELLATION
   ========================================================= */

export function isRequestCancelled(error) {
    return (
        axios.isCancel(error) ||
        error?.name === 'AbortError' ||
        error?.code === 'ERR_CANCELED'
    )
}

/* =========================================================
   API CONFIGURATION STATUS
   ========================================================= */

export function getApiConfiguration() {
    return {
        baseUrl: API_BASE_URL,

        timeout: REQUEST_TIMEOUT,

        withCredentials:
            API_WITH_CREDENTIALS,

        useMockData: USE_MOCK_DATA,

        mode: USE_MOCK_DATA
            ? 'mock'
            : 'api',
    }
}

export default api