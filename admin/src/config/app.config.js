const configuredApiPath =
    import.meta.env.VITE_API_BASE_PATH || '/api/v1'

const apiBasePath = configuredApiPath.replace(/\/+$/, '')

if (
    !/^\/[a-zA-Z0-9/_-]+$/.test(apiBasePath) ||
    apiBasePath.startsWith('//')
) {
    throw new Error('Invalid API base path.')
}

export const APP_CONFIG = Object.freeze({
    name: 'SUE',
    title: 'SUE Administration',
    description: 'Business management portal',

    apiBasePath,

    adminApiBasePath: `${apiBasePath}/admin`,

    csrfEndpoint: `${apiBasePath}/auth/csrf`,

    storefrontUrl:
        import.meta.env.VITE_STOREFRONT_URL || '',

    locale: 'en-KE',
    currency: 'KES',
    timezone: 'Africa/Nairobi',

    sessionStorageKey: 'sue_admin_session_v1',

    requestTimeoutMs: 30000,

    pagination: Object.freeze({
        defaultPage: 1,
        defaultLimit: 25,
        limits: Object.freeze([10, 25, 50, 100]),
    }),
})

export default APP_CONFIG
