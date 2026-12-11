import { APP_CONFIG } from '../config/app.config.js'

import {
    getAdminToken,
    clearAdminSessionIfCurrent,
} from './session.service.js'

import {
    getCsrfHeaders,
    clearCsrfToken,
} from './csrf.service.js'

const SAFE_METHODS = new Set([
    'GET',
    'HEAD',
    'OPTIONS',
])

const SUPPORTED_METHODS = new Set([
    'GET',
    'HEAD',
    'OPTIONS',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
])

export class ApiError extends Error {
    constructor(message, options = {}) {
        super(message)

        this.name = 'ApiError'
        this.status = options.status ?? 0
        this.code = options.code ?? 'API_ERROR'
        this.details = options.details ?? null
        this.requestId = options.requestId ?? null
        this.retryable = options.retryable ?? false
    }
}

function buildUrl(path, query) {
    if (
        typeof path !== 'string' ||
        !path.startsWith('/') ||
        path.startsWith('//') ||
        /[\\?#\u0000-\u0020]/.test(path) ||
        /%(?:2e|2f|5c)/i.test(path) ||
        path.split('/').some(
            (segment) => segment === '.' || segment === '..',
        )
    ) {
        throw new ApiError('Invalid API resource path.', {
            code: 'INVALID_API_PATH',
        })
    }

    const base = APP_CONFIG.adminApiBasePath

    const url = new URL(
        `${base}${path}`,
        window.location.origin,
    )

    if (
        url.origin !== window.location.origin ||
        !url.pathname.startsWith(`${base}/`)
    ) {
        throw new ApiError('Invalid API destination.', {
            code: 'INVALID_API_DESTINATION',
        })
    }

    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (
                value === undefined ||
                value === null ||
                value === ''
            ) {
                continue
            }

            const values = Array.isArray(value)
                ? value
                : [value]

            for (const item of values) {
                if (
                    !['string', 'number', 'boolean'].includes(
                        typeof item,
                    )
                ) {
                    throw new ApiError(
                        'Invalid API query parameter.',
                        {
                            code: 'INVALID_QUERY_PARAMETER',
                        },
                    )
                }

                url.searchParams.append(key, String(item))
            }
        }
    }

    return `${url.pathname}${url.search}`
}

function createResponseError(response, payload) {
    const error = payload?.error ?? {}

    return new ApiError(
        error.message ||
        payload?.message ||
        `Request failed (${response.status}).`,
        {
            status: response.status,
            code:
                error.code ||
                payload?.code ||
                'HTTP_ERROR',

            details:
                error.details ??
                payload?.details ??
                null,

            requestId:
                payload?.requestId ??
                response.headers.get('x-request-id'),

            retryable:
                response.status === 429 ||
                response.status >= 500,
        },
    )
}

async function parseResponse(response) {
    if (
        response.status === 204 ||
        response.status === 205
    ) {
        return null
    }

    const contentType =
        response.headers.get('content-type') || ''

    if (!contentType.toLowerCase().includes('json')) {
        if (!response.ok) {
            return null
        }

        throw new ApiError(
            'The server returned an unexpected response format.',
            {
                status: response.status,
                code: 'INVALID_RESPONSE_FORMAT',
            },
        )
    }

    try {
        return await response.json()
    } catch {
        throw new ApiError(
            'The server returned an invalid JSON response.',
            {
                status: response.status,
                code: 'INVALID_JSON_RESPONSE',
            },
        )
    }
}

export async function apiRequest(path, options = {}) {
    const {
        method = 'GET',
        query,
        body,
        auth = true,
        signal,
        timeoutMs = APP_CONFIG.requestTimeoutMs,
        responseType = 'json',
    } = options

    const requestMethod = String(method).toUpperCase()

    if (!SUPPORTED_METHODS.has(requestMethod)) {
        throw new ApiError('Unsupported request method.', {
            code: 'INVALID_REQUEST_METHOD',
        })
    }

    if (!['json', 'blob'].includes(responseType)) {
        throw new ApiError('Unsupported response type.', {
            code: 'INVALID_RESPONSE_TYPE',
        })
    }

    if (
        !Number.isFinite(timeoutMs) ||
        timeoutMs <= 0
    ) {
        throw new ApiError('Invalid request timeout.', {
            code: 'INVALID_REQUEST_TIMEOUT',
        })
    }

    const url = buildUrl(path, query)

    const token = auth ? getAdminToken() : null

    if (auth && !token) {
        throw new ApiError(
            'Administrator authentication is required.',
            {
                status: 401,
                code: 'ADMIN_AUTHENTICATION_REQUIRED',
            },
        )
    }

    const controller = new AbortController()

    let timedOut = false

    const cancel = () => controller.abort()

    if (signal?.aborted) {
        controller.abort()
    } else {
        signal?.addEventListener('abort', cancel, {
            once: true,
        })
    }

    const timeout = setTimeout(() => {
        timedOut = true
        controller.abort()
    }, timeoutMs)

    try {
        const headers = new Headers({
            Accept: responseType === 'blob'
                ? 'text/csv, application/octet-stream, application/json'
                : 'application/json',
        })

        if (token) {
            headers.set(
                'Authorization',
                `Bearer ${token}`,
            )
        }

        if (!SAFE_METHODS.has(requestMethod)) {
            const csrfHeaders = await getCsrfHeaders()

            for (const [name, value] of Object.entries(
                csrfHeaders,
            )) {
                headers.set(name, value)
            }
        }

        if (controller.signal.aborted) {
            throw new DOMException(
                'Request aborted.',
                'AbortError',
            )
        }

        let requestBody

        if (body !== undefined) {
            if (SAFE_METHODS.has(requestMethod)) {
                throw new ApiError(
                    'This request method does not support a body.',
                    {
                        code: 'INVALID_REQUEST_BODY',
                    },
                )
            }

            headers.set(
                'Content-Type',
                'application/json',
            )

            requestBody = JSON.stringify(body)
        }

        const response = await fetch(url, {
            method: requestMethod,
            headers,
            body: requestBody,
            credentials: 'include',
            cache: 'no-store',
            redirect: 'error',
            signal: controller.signal,
        })

        if (response.status === 401 && auth && token) {
            clearAdminSessionIfCurrent(
                token,
                'unauthorized',
            )
        }

        if (
            response.ok &&
            responseType === 'blob'
        ) {
            return {
                blob: await response.blob(),
                headers: response.headers,
                status: response.status,
            }
        }

        const payload = await parseResponse(response)

        if (!response.ok) {
            const error = createResponseError(
                response,
                payload,
            )

            if (
                error.status === 403 &&
                error.code === 'INVALID_CSRF_TOKEN'
            ) {
                clearCsrfToken()
            }

            throw error
        }

        if (payload === null) {
            return null
        }

        if (payload.success !== true) {
            throw new ApiError(
                'The server returned an invalid success response.',
                {
                    status: response.status,
                    code: 'INVALID_SUCCESS_RESPONSE',
                },
            )
        }

        return payload.data ?? null
    } catch (error) {
        if (error instanceof ApiError) {
            throw error
        }

        if (timedOut) {
            throw new ApiError(
                'The request timed out. Please try again.',
                {
                    code: 'REQUEST_TIMEOUT',
                    retryable: true,
                },
            )
        }

        if (
            controller.signal.aborted ||
            error?.name === 'AbortError'
        ) {
            throw new ApiError(
                'The request was cancelled.',
                {
                    code: 'REQUEST_ABORTED',
                },
            )
        }

        throw new ApiError(
            error?.status
                ? error.message
                : 'Unable to communicate with the server.',
            {
                status: error?.status ?? 0,
                code: error?.code ?? 'NETWORK_ERROR',
                retryable: true,
            },
        )
    } finally {
        clearTimeout(timeout)

        signal?.removeEventListener(
            'abort',
            cancel,
        )
    }
}

export const api = Object.freeze({
    get(path, options = {}) {
        return apiRequest(path, {
            ...options,
            method: 'GET',
        })
    },

    post(path, body, options = {}) {
        return apiRequest(path, {
            ...options,
            method: 'POST',
            body,
        })
    },

    put(path, body, options = {}) {
        return apiRequest(path, {
            ...options,
            method: 'PUT',
            body,
        })
    },

    patch(path, body, options = {}) {
        return apiRequest(path, {
            ...options,
            method: 'PATCH',
            body,
        })
    },

    delete(path, options = {}) {
        return apiRequest(path, {
            ...options,
            method: 'DELETE',
        })
    },

    download(path, options = {}) {
        return apiRequest(path, {
            ...options,
            method: 'GET',
            responseType: 'blob',
        })
    },
})

export default api
