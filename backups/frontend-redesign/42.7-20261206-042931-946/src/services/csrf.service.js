import {
    apiGet,
    ApiError,
    API_WITH_CREDENTIALS,
    USE_MOCK_DATA,
    isRequestCancelled,
} from './api.js'

/* =========================================================
   CSRF SERVICE

   Acquires session-bound security tokens using the existing
   backend CSRF bootstrap endpoint.

   Supports both guest and authenticated customer sessions.

   Tokens are acquired on demand and are not persisted.
   ========================================================= */

/* =========================================================
   CONSTANTS
   ========================================================= */

export const CSRF_ENDPOINT = '/auth/csrf'

export const CSRF_HEADER_NAME = 'X-CSRF-Token'

export const CSRF_TOKEN_BYTES = 32

export const CSRF_TOKEN_LENGTH =
    CSRF_TOKEN_BYTES * 2

const CSRF_TOKEN_PATTERN =
    /^[a-f0-9]{64}$/

const EXPECTED_HEADER_NAME =
    CSRF_HEADER_NAME.toLowerCase()

/* =========================================================
   ERROR CODES
   ========================================================= */

export const CSRF_ERROR_CODES = Object.freeze({
    TOKEN_UNAVAILABLE:
        'CSRF_TOKEN_UNAVAILABLE',

    INVALID_TOKEN:
        'INVALID_CSRF_TOKEN',

    INVALID_RESPONSE:
        'INVALID_CSRF_RESPONSE',

    INVALID_HEADER:
        'INVALID_CSRF_HEADER',

    INVALID_ORIGIN:
        'INVALID_REQUEST_ORIGIN',

    CREDENTIALS_REQUIRED:
        'CSRF_CREDENTIALS_REQUIRED',

    MOCK_MODE:
        'CSRF_MOCK_MODE',

    ACQUISITION_FAILED:
        'CSRF_ACQUISITION_FAILED',

    SESSION_EXPIRED:
        'SESSION_EXPIRED',

    AUTHENTICATION_REQUIRED:
        'AUTHENTICATION_REQUIRED',

    UNAUTHENTICATED:
        'UNAUTHENTICATED',

    SESSION_UNAVAILABLE:
        'SESSION_UNAVAILABLE',

    REQUEST_CANCELLED:
        'CSRF_REQUEST_CANCELLED',
})

/* =========================================================
   SAFE ERROR MESSAGES
   ========================================================= */

const ERROR_MESSAGES = Object.freeze({
    [CSRF_ERROR_CODES.TOKEN_UNAVAILABLE]:
        'A security token could not be obtained. Please try again.',

    [CSRF_ERROR_CODES.INVALID_TOKEN]:
        'Your security session could not be verified. Please refresh and try again.',

    [CSRF_ERROR_CODES.INVALID_RESPONSE]:
        'The security service returned an invalid response.',

    [CSRF_ERROR_CODES.INVALID_HEADER]:
        'The security service configuration could not be verified.',

    [CSRF_ERROR_CODES.INVALID_ORIGIN]:
        'The request origin could not be verified.',

    [CSRF_ERROR_CODES.CREDENTIALS_REQUIRED]:
        'Secure session credentials are unavailable.',

    [CSRF_ERROR_CODES.MOCK_MODE]:
        'Security token acquisition is unavailable in mock mode.',

    [CSRF_ERROR_CODES.ACQUISITION_FAILED]:
        'The security service is temporarily unavailable. Please try again.',

    [CSRF_ERROR_CODES.SESSION_EXPIRED]:
        'Your session has expired. Please refresh and try again.',

    [CSRF_ERROR_CODES.AUTHENTICATION_REQUIRED]:
        'Your authentication session could not be verified.',

    [CSRF_ERROR_CODES.UNAUTHENTICATED]:
        'Your authentication session could not be verified.',

    [CSRF_ERROR_CODES.SESSION_UNAVAILABLE]:
        'Your security session is temporarily unavailable.',

    [CSRF_ERROR_CODES.REQUEST_CANCELLED]:
        'The security request was cancelled.',
})

const KNOWN_ERROR_CODES = new Set(
    Object.values(CSRF_ERROR_CODES)
)

/* =========================================================
   INTERNAL ERROR FACTORY
   ========================================================= */

function createCsrfError(
    code,
    {
        status = null,
    } = {}
) {
    const safeCode =
        KNOWN_ERROR_CODES.has(code)
            ? code
            : CSRF_ERROR_CODES.ACQUISITION_FAILED

    return new ApiError(
        ERROR_MESSAGES[safeCode],
        {
            code: safeCode,
            status,
        }
    )
}

/* =========================================================
   CANCELLATION
   ========================================================= */

function assertNotAborted(signal) {
    if (signal?.aborted === true) {
        const error = new Error(
            ERROR_MESSAGES[
                CSRF_ERROR_CODES.REQUEST_CANCELLED
            ]
        )

        error.name = 'AbortError'

        throw error
    }
}

/* =========================================================
   SERVICE AVAILABILITY
   ========================================================= */

export function getCsrfServiceAvailability() {
    if (USE_MOCK_DATA === true) {
        return {
            available: false,
            code: CSRF_ERROR_CODES.MOCK_MODE,
        }
    }

    if (API_WITH_CREDENTIALS !== true) {
        return {
            available: false,
            code:
                CSRF_ERROR_CODES.CREDENTIALS_REQUIRED,
        }
    }

    return {
        available: true,
        code: null,
    }
}

export function assertCsrfServiceAvailable() {
    const availability =
        getCsrfServiceAvailability()

    if (!availability.available) {
        throw createCsrfError(
            availability.code
        )
    }

    return true
}

/* =========================================================
   TOKEN VALIDATION
   ========================================================= */

export function isValidCsrfToken(token) {
    return (
        typeof token === 'string' &&
        token.length === CSRF_TOKEN_LENGTH &&
        CSRF_TOKEN_PATTERN.test(token)
    )
}

export function assertValidCsrfToken(token) {
    if (!isValidCsrfToken(token)) {
        throw createCsrfError(
            CSRF_ERROR_CODES.INVALID_TOKEN
        )
    }

    return token
}

/* =========================================================
   HEADER VALIDATION

   The backend returns its configured header name.

   Only the header currently supported by the frontend
   is accepted. Unexpected header names fail closed.
   ========================================================= */

export function isValidCsrfHeaderName(headerName) {
    return (
        typeof headerName === 'string' &&
        headerName.toLowerCase() ===
            EXPECTED_HEADER_NAME
    )
}

export function assertValidCsrfHeaderName(
    headerName
) {
    if (!isValidCsrfHeaderName(headerName)) {
        throw createCsrfError(
            CSRF_ERROR_CODES.INVALID_HEADER
        )
    }

    return CSRF_HEADER_NAME
}

/* =========================================================
   RESPONSE NORMALIZATION

   apiGet already unwraps the standard API envelope.

   Expected backend data:

   {
       csrfToken: string,
       headerName: string
   }
   ========================================================= */

export function normalizeCsrfResponse(response) {
    if (
        response === null ||
        typeof response !== 'object' ||
        Array.isArray(response)
    ) {
        throw createCsrfError(
            CSRF_ERROR_CODES.INVALID_RESPONSE
        )
    }

    if (
        !Object.prototype.hasOwnProperty.call(
            response,
            'csrfToken'
        ) ||
        !Object.prototype.hasOwnProperty.call(
            response,
            'headerName'
        )
    ) {
        throw createCsrfError(
            CSRF_ERROR_CODES.INVALID_RESPONSE
        )
    }

    const csrfToken =
        assertValidCsrfToken(
            response.csrfToken
        )

    const headerName =
        assertValidCsrfHeaderName(
            response.headerName
        )

    return {
        csrfToken,
        headerName,
    }
}

/* =========================================================
   ERROR IDENTIFICATION
   ========================================================= */

export function isCsrfSecurityError(error) {
    return Boolean(
        error &&
        typeof error.code === 'string' &&
        KNOWN_ERROR_CODES.has(error.code)
    )
}

/* =========================================================
   ERROR NORMALIZATION

   Do not forward raw response bodies, request configuration,
   security tokens or arbitrary server messages.
   ========================================================= */

export function normalizeCsrfError(error) {
    if (isRequestCancelled(error)) {
        return error
    }

    const status =
        Number.isInteger(error?.status) &&
        error.status >= 100 &&
        error.status <= 599
            ? error.status
            : null

    if (isCsrfSecurityError(error)) {
        return createCsrfError(
            error.code,
            {
                status,
            }
        )
    }

    if (status === 401) {
        return createCsrfError(
            CSRF_ERROR_CODES.AUTHENTICATION_REQUIRED,
            {
                status,
            }
        )
    }

    return createCsrfError(
        CSRF_ERROR_CODES.ACQUISITION_FAILED,
        {
            status,
        }
    )
}

/* =========================================================
   ACQUIRE CSRF CONTEXT

   No token cache.
   No automatic retry.
   No mutation requests.
   No authentication requirement for guest acquisition.
   ========================================================= */

export async function getCsrfContext(
    {
        signal,
    } = {}
) {
    assertNotAborted(signal)

    assertCsrfServiceAvailable()

    try {
        const response = await apiGet(
            CSRF_ENDPOINT,
            {
                signal,

                withCredentials: true,

                headers: {
                    Accept: 'application/json',
                },
            }
        )

        assertNotAborted(signal)

        return normalizeCsrfResponse(
            response
        )
    } catch (error) {
        if (isRequestCancelled(error)) {
            throw error
        }

        assertNotAborted(signal)

        throw normalizeCsrfError(error)
    }
}

/* =========================================================
   ACQUIRE TOKEN
   ========================================================= */

export async function getCsrfToken(
    options = {}
) {
    const context =
        await getCsrfContext(options)

    return context.csrfToken
}

/* =========================================================
   CREATE PROTECTED REQUEST HEADERS
   ========================================================= */

export function createCsrfHeaders(
    csrfToken,
    {
        headerName = CSRF_HEADER_NAME,
    } = {}
) {
    const validatedToken =
        assertValidCsrfToken(csrfToken)

    const validatedHeader =
        assertValidCsrfHeaderName(headerName)

    return {
        [validatedHeader]: validatedToken,
    }
}

/* =========================================================
   ACQUIRE PROTECTED REQUEST HEADERS
   ========================================================= */

export async function getCsrfHeaders(
    options = {}
) {
    const context =
        await getCsrfContext(options)

    return createCsrfHeaders(
        context.csrfToken,
        {
            headerName:
                context.headerName,
        }
    )
}

/* =========================================================
   INTEGRATION STATUS

   Contains configuration metadata only.
   Never contains an acquired security token.
   ========================================================= */

export function getCsrfServiceIntegrationStatus() {
    const availability =
        getCsrfServiceAvailability()

    return {
        available:
            availability.available,

        unavailableCode:
            availability.code,

        endpoint:
            CSRF_ENDPOINT,

        method:
            'GET',

        headerName:
            CSRF_HEADER_NAME,

        tokenLength:
            CSRF_TOKEN_LENGTH,

        tokenEncoding:
            'lowercase-hex',

        sessionBound:
            true,

        supportsGuests:
            true,

        supportsAuthenticatedCustomers:
            true,

        requiresCredentials:
            true,

        credentialsConfigured:
            API_WITH_CREDENTIALS === true,

        mockMode:
            USE_MOCK_DATA === true,

        persistentTokenStorage:
            false,

        tokenCaching:
            false,

        automaticRetries:
            false,

        automaticMutationRequests:
            false,

        supportsCancellation:
            true,

        validatesResponse:
            true,

        validatesHeaderName:
            true,

        exposesTokenInDiagnostics:
            false,

        runtimeVerified:
            false,
    }
}

/* =========================================================
   PUBLIC SERVICE INTERFACE
   ========================================================= */

export const csrfService = Object.freeze({
    getAvailability:
        getCsrfServiceAvailability,

    assertAvailable:
        assertCsrfServiceAvailable,

    isValidToken:
        isValidCsrfToken,

    assertValidToken:
        assertValidCsrfToken,

    isValidHeaderName:
        isValidCsrfHeaderName,

    assertValidHeaderName:
        assertValidCsrfHeaderName,

    normalizeResponse:
        normalizeCsrfResponse,

    normalizeError:
        normalizeCsrfError,

    isSecurityError:
        isCsrfSecurityError,

    getContext:
        getCsrfContext,

    getToken:
        getCsrfToken,

    createHeaders:
        createCsrfHeaders,

    getHeaders:
        getCsrfHeaders,

    getIntegrationStatus:
        getCsrfServiceIntegrationStatus,
})

export default csrfService
