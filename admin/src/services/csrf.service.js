import { APP_CONFIG } from '../config/app.config.js'

let cachedToken = null
let pendingRequest = null
let generation = 0

function validateCsrfResponse(payload) {
    const data = payload?.data

    if (
        payload?.success !== true ||
        typeof data?.csrfToken !== 'string' ||
        !/^[a-f0-9]{64}$/.test(data.csrfToken)
    ) {
        throw new Error('Invalid CSRF token response.')
    }

    if (
        typeof data.headerName !== 'string' ||
        !/^[a-z0-9-]+$/i.test(data.headerName) ||
        !/^x-/i.test(data.headerName)
    ) {
        throw new Error('Invalid CSRF header configuration.')
    }

    return Object.freeze({
        token: data.csrfToken,
        headerName: data.headerName.toLowerCase(),
    })
}

export function clearCsrfToken() {
    generation += 1
    cachedToken = null
    pendingRequest = null
}

export async function getCsrfToken() {
    if (cachedToken) {
        return cachedToken
    }

    if (pendingRequest) {
        return pendingRequest
    }

    const requestGeneration = generation
    const controller = new AbortController()

    const timeout = setTimeout(
        () => controller.abort(),
        APP_CONFIG.requestTimeoutMs,
    )

    const request = (async () => {
        try {
            const response = await fetch(
                APP_CONFIG.csrfEndpoint,
                {
                    method: 'GET',
                    credentials: 'include',
                    cache: 'no-store',
                    redirect: 'error',
                    headers: {
                        Accept: 'application/json',
                    },
                    signal: controller.signal,
                },
            )

            const payload = await response.json().catch(
                () => null,
            )

            if (!response.ok) {
                const error = new Error(
                    payload?.error?.message ||
                    payload?.message ||
                    'Unable to establish a security token.',
                )

                error.status = response.status
                error.code =
                    payload?.error?.code ||
                    'CSRF_REQUEST_FAILED'

                throw error
            }

            const token = validateCsrfResponse(payload)

            if (requestGeneration !== generation) {
                throw new Error(
                    'Security token request was superseded.',
                )
            }

            cachedToken = token

            return token
        } finally {
            clearTimeout(timeout)
        }
    })()

    pendingRequest = request

    try {
        return await request
    } finally {
        if (pendingRequest === request) {
            pendingRequest = null
        }
    }
}

export async function getCsrfHeaders() {
    const { token, headerName } = await getCsrfToken()

    return {
        [headerName]: token,
    }
}
