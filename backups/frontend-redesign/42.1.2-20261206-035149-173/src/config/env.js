/* =========================================================
   SUE - CENTRALIZED ENVIRONMENT CONFIGURATION
   File: src/config/env.js
   ========================================================= */

const RAW_ENV = import.meta.env

/* =========================================================
   ENVIRONMENT PARSERS
   ========================================================= */

export function readBoolean(value, fallback = false) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return fallback
    }

    const normalized = String(value)
        .trim()
        .toLowerCase()

    if (
        normalized === 'true' ||
        normalized === '1'
    ) {
        return true
    }

    if (
        normalized === 'false' ||
        normalized === '0'
    ) {
        return false
    }

    return fallback
}

export function readString(value, fallback = '') {
    if (typeof value !== 'string') {
        return fallback
    }

    return value.trim() || fallback
}

export function readInteger(
    value,
    fallback,
    minimum = 1,
    maximum = Number.MAX_SAFE_INTEGER
) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return fallback
    }

    const parsed = Number(value)

    if (
        !Number.isSafeInteger(parsed) ||
        parsed < minimum ||
        parsed > maximum
    ) {
        return fallback
    }

    return parsed
}

export function readList(value) {
    if (typeof value !== 'string') {
        return []
    }

    return Array.from(
        new Set(
            value
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean)
        )
    )
}

/* =========================================================
   URL NORMALIZATION
   ========================================================= */

function normalizePublicUrl(value, fallback = '') {
    const candidate = readString(value)

    if (!candidate) {
        return fallback
    }

    try {
        const url = new URL(candidate)

        if (
            url.username ||
            url.password
        ) {
            return fallback
        }

        if (url.protocol === 'https:') {
            return url.href.replace(/\/+$/, '')
        }

        if (
            RAW_ENV.DEV === true &&
            url.protocol === 'http:'
        ) {
            return url.href.replace(/\/+$/, '')
        }

        return fallback
    } catch {
        return fallback
    }
}

function normalizeApiBaseUrl(value) {
    const fallback = '/api/v1'

    const candidate = readString(
        value,
        fallback
    )

    if (
        candidate.includes('\\') ||
        candidate.includes('?') ||
        candidate.includes('#') ||
        Array.from(candidate).some(
            (character) =>
                character.charCodeAt(0) < 32 ||
                character.charCodeAt(0) === 127
        )
    ) {
        return fallback
    }

    if (
        candidate.startsWith('/') &&
        !candidate.startsWith('//')
    ) {
        try {
            const url = new URL(
                candidate,
                'https://sue.invalid'
            )

            if (
                url.origin !== 'https://sue.invalid' ||
                url.pathname.startsWith('//')
            ) {
                return fallback
            }

            return (
                url.pathname.replace(/\/+$/, '') ||
                fallback
            )
        } catch {
            return fallback
        }
    }

    return normalizePublicUrl(
        candidate,
        fallback
    )
}

/* =========================================================
   APPLICATION ENVIRONMENT
   ========================================================= */

export const IS_DEVELOPMENT =
    RAW_ENV.DEV === true

export const IS_PRODUCTION =
    RAW_ENV.PROD === true

export const APP_MODE =
    readString(
        RAW_ENV.MODE,
        IS_PRODUCTION
            ? 'production'
            : 'development'
    )

export const USE_MOCK_DATA =
    IS_DEVELOPMENT &&
    readBoolean(
        RAW_ENV.VITE_USE_MOCK_DATA,
        true
    )

/* =========================================================
   APPLICATION CONFIGURATION
   ========================================================= */

export const appConfig = Object.freeze({
    name: readString(
        RAW_ENV.VITE_APP_NAME,
        'SUE'
    ),

    tagline: readString(
        RAW_ENV.VITE_APP_TAGLINE,
        'Books, Wellness & Growth'
    ),

    environment: APP_MODE,

    isDevelopment: IS_DEVELOPMENT,

    isProduction: IS_PRODUCTION,

    url: normalizePublicUrl(
        RAW_ENV.VITE_APP_URL
    ),

    locale: readString(
        RAW_ENV.VITE_APP_LOCALE,
        'en-KE'
    ),

    timezone: readString(
        RAW_ENV.VITE_APP_TIMEZONE,
        'Africa/Nairobi'
    ),

    currency: readString(
        RAW_ENV.VITE_APP_CURRENCY,
        'KES'
    ).toUpperCase(),

    country: readString(
        RAW_ENV.VITE_APP_COUNTRY,
        'KE'
    ).toUpperCase(),
})

/* =========================================================
   API CONFIGURATION
   ========================================================= */

export const apiConfig = Object.freeze({
    baseUrl: normalizeApiBaseUrl(
        RAW_ENV.VITE_API_BASE_URL
    ),

    timeout: readInteger(
        RAW_ENV.VITE_API_TIMEOUT,
        15000,
        1000,
        120000
    ),

    withCredentials: readBoolean(
        RAW_ENV.VITE_API_WITH_CREDENTIALS,
        true
    ),

    useMockData: USE_MOCK_DATA,
})

/* =========================================================
   BUSINESS CONFIGURATION
   ========================================================= */

export const businessConfig = Object.freeze({
    name: readString(
        RAW_ENV.VITE_BUSINESS_NAME,
        appConfig.name
    ),

    email: readString(
        RAW_ENV.VITE_CONTACT_EMAIL
    ),

    phone: readString(
        RAW_ENV.VITE_CONTACT_PHONE
    ),

    whatsapp: readString(
        RAW_ENV.VITE_CONTACT_WHATSAPP
    ),

    location: readString(
        RAW_ENV.VITE_CONTACT_LOCATION,
        'Nairobi, Kenya'
    ),

    businessHours: readString(
        RAW_ENV.VITE_BUSINESS_HOURS
    ),
})

/* =========================================================
   SOCIAL MEDIA
   ========================================================= */

export const socialConfig = Object.freeze({
    instagram: normalizePublicUrl(
        RAW_ENV.VITE_INSTAGRAM_URL
    ),

    facebook: normalizePublicUrl(
        RAW_ENV.VITE_FACEBOOK_URL
    ),

    linkedin: normalizePublicUrl(
        RAW_ENV.VITE_LINKEDIN_URL
    ),

    tiktok: normalizePublicUrl(
        RAW_ENV.VITE_TIKTOK_URL
    ),

    youtube: normalizePublicUrl(
        RAW_ENV.VITE_YOUTUBE_URL
    ),

    x: normalizePublicUrl(
        RAW_ENV.VITE_X_URL
    ),
})

/* =========================================================
   MEDIA CONFIGURATION
   ========================================================= */

export const mediaConfig = Object.freeze({
    baseUrl: normalizePublicUrl(
        RAW_ENV.VITE_MEDIA_BASE_URL
    ),

    cdnUrl: normalizePublicUrl(
        RAW_ENV.VITE_CDN_URL
    ),

    defaultBookImage: readString(
        RAW_ENV.VITE_DEFAULT_BOOK_IMAGE,
        '/images/books/placeholder.webp'
    ),

    defaultProgramImage: readString(
        RAW_ENV.VITE_DEFAULT_PROGRAM_IMAGE,
        '/images/programs/placeholder.webp'
    ),

    defaultBlogImage: readString(
        RAW_ENV.VITE_DEFAULT_BLOG_IMAGE,
        '/images/blog/placeholder.webp'
    ),
})

/* =========================================================
   AUTHENTICATION
   ========================================================= */

const authEnabled =
    !USE_MOCK_DATA &&
    readBoolean(
        RAW_ENV.VITE_AUTH_ENABLED
    )

export const authConfig = Object.freeze({
    enabled: authEnabled,

    mode: 'cookie',

    emailVerificationEnabled:
        authEnabled &&
        readBoolean(
            RAW_ENV.VITE_EMAIL_VERIFICATION_ENABLED
        ),

    phoneVerificationEnabled:
        authEnabled &&
        readBoolean(
            RAW_ENV.VITE_PHONE_VERIFICATION_ENABLED
        ),

    passwordResetEnabled:
        authEnabled &&
        readBoolean(
            RAW_ENV.VITE_PASSWORD_RESET_ENABLED
        ),

    googleEnabled:
        authEnabled &&
        Boolean(
            readString(
                RAW_ENV.VITE_GOOGLE_CLIENT_ID
            )
        ) &&
        readBoolean(
            RAW_ENV.VITE_GOOGLE_AUTH_ENABLED
        ),

    googleClientId: readString(
        RAW_ENV.VITE_GOOGLE_CLIENT_ID
    ),
})

/* =========================================================
   BOOK CATALOGUE
   ========================================================= */

export const booksConfig = Object.freeze({
    pageSize: readInteger(
        RAW_ENV.VITE_BOOKS_PAGE_SIZE,
        12,
        1,
        100
    ),

    featuredLimit: readInteger(
        RAW_ENV.VITE_FEATURED_BOOKS_LIMIT,
        8,
        1,
        50
    ),

    relatedLimit: readInteger(
        RAW_ENV.VITE_RELATED_BOOKS_LIMIT,
        4,
        1,
        50
    ),

    lowStockThreshold: readInteger(
        RAW_ENV.VITE_BOOK_LOW_STOCK_THRESHOLD,
        5,
        0,
        1000
    ),

    searchEnabled: readBoolean(
        RAW_ENV.VITE_BOOK_SEARCH_ENABLED,
        true
    ),

    filtersEnabled: readBoolean(
        RAW_ENV.VITE_BOOK_FILTERS_ENABLED,
        true
    ),

    wishlistEnabled:
        authEnabled &&
        readBoolean(
            RAW_ENV.VITE_WISHLIST_ENABLED
        ),
})

/* =========================================================
   WELLNESS PROGRAMS
   ========================================================= */

const programsEnabled = readBoolean(
    RAW_ENV.VITE_PROGRAMS_ENABLED,
    true
)

export const programsConfig = Object.freeze({
    enabled: programsEnabled,

    registrationEnabled:
        programsEnabled &&
        !USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_PROGRAM_REGISTRATION_ENABLED
        ),

    pageSize: readInteger(
        RAW_ENV.VITE_PROGRAMS_PAGE_SIZE,
        9,
        1,
        100
    ),

    featuredLimit: readInteger(
        RAW_ENV.VITE_FEATURED_PROGRAMS_LIMIT,
        3,
        1,
        50
    ),

    relatedLimit: readInteger(
        RAW_ENV.VITE_RELATED_PROGRAMS_LIMIT,
        3,
        1,
        50
    ),
})

/* =========================================================
   BLOG
   ========================================================= */

const blogEnabled = readBoolean(
    RAW_ENV.VITE_BLOG_ENABLED,
    true
)

export const blogConfig = Object.freeze({
    enabled: blogEnabled,

    pageSize: readInteger(
        RAW_ENV.VITE_BLOG_PAGE_SIZE,
        9,
        1,
        100
    ),

    latestLimit: readInteger(
        RAW_ENV.VITE_LATEST_ARTICLES_LIMIT,
        3,
        1,
        50
    ),

    relatedLimit: readInteger(
        RAW_ENV.VITE_RELATED_ARTICLES_LIMIT,
        3,
        1,
        50
    ),

    commentsEnabled:
        blogEnabled &&
        !USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_BLOG_COMMENTS_ENABLED
        ),
})

/* =========================================================
   CART
   ========================================================= */

const cartEnabled = readBoolean(
    RAW_ENV.VITE_CART_ENABLED,
    true
)

const cartServerSyncEnabled =
    cartEnabled &&
    !USE_MOCK_DATA &&
    readBoolean(
        RAW_ENV.VITE_CART_SERVER_SYNC_ENABLED
    )

export const cartConfig = Object.freeze({
    enabled: cartEnabled,

    storageMode: readString(
        RAW_ENV.VITE_CART_STORAGE_MODE,
        'local'
    ),

    storageKey: readString(
        RAW_ENV.VITE_CART_STORAGE_KEY,
        'sue_cart'
    ),

    openOnAdd: readBoolean(
        RAW_ENV.VITE_CART_OPEN_ON_ADD,
        true
    ),

    maxItemQuantity: readInteger(
        RAW_ENV.VITE_CART_MAX_ITEM_QUANTITY,
        99,
        1,
        999
    ),

    maxUniqueItems: readInteger(
        RAW_ENV.VITE_CART_MAX_UNIQUE_ITEMS,
        100,
        1,
        500
    ),

    serverSyncEnabled:
        cartServerSyncEnabled,

    guestMergeEnabled:
        cartServerSyncEnabled &&
        authEnabled &&
        readBoolean(
            RAW_ENV.VITE_CART_GUEST_MERGE_ENABLED
        ),

    serverValidationEnabled:
        cartEnabled &&
        !USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_CART_SERVER_VALIDATION_ENABLED
        ),
})

/* =========================================================
   CHECKOUT AND ORDERS
   ========================================================= */

const ordersEnabled = readBoolean(
    RAW_ENV.VITE_ORDERS_ENABLED,
    true
)

export const checkoutConfig = Object.freeze({
    enabled: false,

    guestCheckoutEnabled: readBoolean(
        RAW_ENV.VITE_GUEST_CHECKOUT_ENABLED,
        false
    ),

    previewEnabled:
        IS_DEVELOPMENT &&
        USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_CHECKOUT_PREVIEW_ENABLED
        ),

    couponsEnabled: false,
})

export const ordersConfig = Object.freeze({
    enabled: ordersEnabled,

    historyEnabled:
        ordersEnabled &&
        authEnabled &&
        !USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_ORDER_HISTORY_ENABLED
        ),

    trackingEnabled:
        ordersEnabled &&
        !USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_ORDER_TRACKING_ENABLED
        ),

    confirmationSandboxEnabled:
        IS_DEVELOPMENT &&
        USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_ORDER_CONFIRMATION_SANDBOX
        ),
})

/* =========================================================
   PAYMENTS
   Reserved until backend integration is verified.
   ========================================================= */

export const paymentsConfig = Object.freeze({
    enabled: false,

    mpesaEnabled: false,

    cardEnabled: false,

    cashOnDeliveryEnabled: false,

    methods: Object.freeze([]),

    allowedOrigins: Object.freeze([]),
})

/* =========================================================
   SHIPPING
   ========================================================= */

export const shippingConfig = Object.freeze({
    enabled: false,

    country: readString(
        RAW_ENV.VITE_SHIPPING_COUNTRY,
        'KE'
    ),

    estimatesEnabled: false,

    pickupEnabled: false,

    pickupLocation: readString(
        RAW_ENV.VITE_PICKUP_LOCATION
    ),
})

/* =========================================================
   CONTENT MANAGEMENT
   ========================================================= */

const contentEnabled = readBoolean(
    RAW_ENV.VITE_DYNAMIC_CONTENT_ENABLED,
    true
)

export const contentConfig = Object.freeze({
    enabled: contentEnabled,

    homepageEnabled:
        contentEnabled &&
        readBoolean(
            RAW_ENV.VITE_DYNAMIC_HOMEPAGE_ENABLED,
            true
        ),

    navigationEnabled:
        contentEnabled &&
        readBoolean(
            RAW_ENV.VITE_DYNAMIC_NAVIGATION_ENABLED
        ),

    footerEnabled:
        contentEnabled &&
        readBoolean(
            RAW_ENV.VITE_DYNAMIC_FOOTER_ENABLED
        ),

    previewEnabled:
        contentEnabled &&
        IS_DEVELOPMENT &&
        USE_MOCK_DATA,
})

/* =========================================================
   CUSTOMER SUPPORT
   ========================================================= */

const supportEnabled =
    contentEnabled &&
    readBoolean(
        RAW_ENV.VITE_SUPPORT_ENABLED,
        true
    )

/*
 * Contact submission is opt-in and disabled by default.
 * The effective flag additionally requires real API
 * transport and credentialed requests.
 *
 * Backend availability, privacy consent and CSRF
 * validation remain independent requirements.
 */

const contactSubmissionRequested =
    supportEnabled &&
    readBoolean(
        RAW_ENV.VITE_CONTACT_ENABLED,
        true
    ) &&
    readBoolean(
        RAW_ENV.VITE_CONTACT_SUBMISSION_ENABLED,
        false
    )

const contactSubmissionEnabled =
    contactSubmissionRequested === true &&
    USE_MOCK_DATA === false &&
    apiConfig.withCredentials === true

export const supportConfig = Object.freeze({
    enabled: supportEnabled,

    knowledgeBaseEnabled:
        supportEnabled &&
        readBoolean(
            RAW_ENV.VITE_KNOWLEDGE_BASE_ENABLED,
            true
        ),

    faqEnabled:
        supportEnabled &&
        readBoolean(
            RAW_ENV.VITE_FAQ_ENABLED,
            true
        ),

    contactEnabled:
        supportEnabled &&
        readBoolean(
            RAW_ENV.VITE_CONTACT_ENABLED,
            true
        ),

    contactSubmissionRequested,

    contactSubmissionEnabled,

    ticketsEnabled: false,

    attachmentsEnabled: false,

    liveChatEnabled: false,
})

/* =========================================================
   NEWSLETTER
   ========================================================= */

export const newsletterConfig = Object.freeze({
    enabled: readBoolean(
        RAW_ENV.VITE_NEWSLETTER_ENABLED,
        true
    ),

    doubleOptIn: readBoolean(
        RAW_ENV.VITE_NEWSLETTER_DOUBLE_OPT_IN,
        true
    ),
})

/* =========================================================
   SEARCH ENGINE OPTIMIZATION
   ========================================================= */

const siteUrl = normalizePublicUrl(
    RAW_ENV.VITE_SITE_URL,
    appConfig.url
)

export const seoConfig = Object.freeze({
    title: readString(
        RAW_ENV.VITE_SITE_TITLE,
        `${appConfig.name} | ${appConfig.tagline}`
    ),

    description: readString(
        RAW_ENV.VITE_SITE_DESCRIPTION
    ),

    siteUrl,

    defaultOgImage: readString(
        RAW_ENV.VITE_SITE_DEFAULT_OG_IMAGE
    ),

    indexingEnabled:
        IS_PRODUCTION &&
        !USE_MOCK_DATA &&
        Boolean(siteUrl) &&
        readBoolean(
            RAW_ENV.VITE_SEARCH_ENGINE_INDEXING
        ),
})

/* =========================================================
   ANALYTICS AND MONITORING
   ========================================================= */

export const analyticsConfig = Object.freeze({
    enabled:
        IS_PRODUCTION &&
        !USE_MOCK_DATA &&
        readBoolean(
            RAW_ENV.VITE_ANALYTICS_ENABLED
        ),

    googleAnalyticsId: readString(
        RAW_ENV.VITE_GOOGLE_ANALYTICS_ID
    ),

    googleTagManagerId: readString(
        RAW_ENV.VITE_GOOGLE_TAG_MANAGER_ID
    ),

    sentryDsn: readString(
        RAW_ENV.VITE_SENTRY_DSN
    ),
})

/* =========================================================
   MAINTENANCE
   ========================================================= */

export const maintenanceConfig = Object.freeze({
    enabled: readBoolean(
        RAW_ENV.VITE_MAINTENANCE_MODE
    ),

    message: readString(
        RAW_ENV.VITE_MAINTENANCE_MESSAGE,
        'We are currently updating our website.'
    ),
})

/* =========================================================
   CENTRALIZED CONFIGURATION
   ========================================================= */

export const env = Object.freeze({
    app: appConfig,

    api: apiConfig,

    business: businessConfig,

    social: socialConfig,

    media: mediaConfig,

    auth: authConfig,

    books: booksConfig,

    programs: programsConfig,

    blog: blogConfig,

    cart: cartConfig,

    checkout: checkoutConfig,

    orders: ordersConfig,

    payments: paymentsConfig,

    shipping: shippingConfig,

    content: contentConfig,

    support: supportConfig,

    newsletter: newsletterConfig,

    seo: seoConfig,

    analytics: analyticsConfig,

    maintenance: maintenanceConfig,
})

export default env