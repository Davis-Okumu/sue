import dotenv from 'dotenv';
import { isIP } from 'node:net';
import { inspectPaymentProviders } from '../modules/payments/providers/provider.config.js';

// ==================================================
// LOAD ENVIRONMENT
// ==================================================

dotenv.config({
    quiet: true,
});

const RAW_ENV = process.env;
const errors = [];

// ==================================================
// CONFIGURATION HELPERS
// ==================================================

function addError(key, message) {
    errors.push(`${key}: ${message}`);
}

export function readString(
    key,
    fallback = '',
    {
        required = false,
        trim = true,
        maxLength = 4096,
    } = {},
) {
    const raw = RAW_ENV[key];

    let value = raw === undefined
        ? fallback
        : String(raw);

    if (trim) {
        value = value.trim();
    }

    if (required && !value) {
        addError(key, 'A value is required.');
    }

    if (value.length > maxLength) {
        addError(
            key,
            `Must not exceed ${maxLength} characters.`,
        );
    }

    return value;
}

export function readBoolean(key, fallback = false) {
    const raw = RAW_ENV[key];

    if (raw === undefined) {
        return fallback;
    }

    const value = String(raw).trim().toLowerCase();

    if (['true', '1'].includes(value)) {
        return true;
    }

    if (['false', '0'].includes(value)) {
        return false;
    }

    addError(key, 'Must be true, false, 1 or 0.');

    return fallback;
}

export function readInteger(
    key,
    fallback,
    {
        min = 0,
        max = Number.MAX_SAFE_INTEGER,
    } = {},
) {
    const raw = RAW_ENV[key];

    if (raw === undefined) {
        return fallback;
    }

    const text = String(raw).trim();

    if (!/^-?\d+$/.test(text)) {
        addError(key, 'Must be an integer.');

        return fallback;
    }

    const value = Number(text);

    if (
        !Number.isSafeInteger(value)
        || value < min
        || value > max
    ) {
        addError(
            key,
            `Must be between ${min} and ${max}.`,
        );

        return fallback;
    }

    return value;
}

export function readEnum(key, fallback, allowed) {
    const value = readString(key, fallback);

    if (!allowed.includes(value)) {
        addError(
            key,
            `Must be one of: ${allowed.join(', ')}.`,
        );

        return fallback;
    }

    return value;
}

export function readList(key, fallback = []) {
    const raw = RAW_ENV[key];

    if (raw === undefined) {
        return Object.freeze([...fallback]);
    }

    return Object.freeze([
        ...new Set(
            String(raw)
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean),
        ),
    ]);
}

function readUrl(
    key,
    fallback = '',
    {
        required = false,
        originOnly = false,
        httpsOnly = false,
    } = {},
) {
    const value = readString(key, fallback, {
        required,
    });

    if (!value) {
        return '';
    }

    try {
        const url = new URL(value);

        if (!['http:', 'https:'].includes(url.protocol)) {
            throw new Error('Unsupported protocol.');
        }

        if (url.username || url.password) {
            throw new Error(
                'Embedded credentials are not permitted.',
            );
        }

        if (httpsOnly && url.protocol !== 'https:') {
            throw new Error('HTTPS is required.');
        }

        if (
            originOnly
            && (
                url.pathname !== '/'
                || url.search
                || url.hash
            )
        ) {
            throw new Error(
                'Only a URL origin is permitted.',
            );
        }

        return originOnly
            ? url.origin
            : url.href;
    } catch {
        addError(key, 'Must contain a valid permitted URL.');

        return fallback;
    }
}

function readOriginList(key, fallback = []) {
    const values = readList(key, fallback);
    const origins = [];

    for (const value of values) {
        try {
            const url = new URL(value);

            if (
                !['http:', 'https:'].includes(url.protocol)
                || url.username
                || url.password
                || url.pathname !== '/'
                || url.search
                || url.hash
            ) {
                throw new Error('Invalid origin.');
            }

            origins.push(url.origin);
        } catch {
            addError(
                key,
                'Contains an invalid HTTP or HTTPS origin.',
            );
        }
    }

    return Object.freeze([...new Set(origins)]);
}

function readTimezone(key, fallback) {
    const value = readString(key, fallback);

    try {
        new Intl.DateTimeFormat('en', {
            timeZone: value,
        });

        return value;
    } catch {
        addError(key, 'Invalid IANA timezone.');

        return fallback;
    }
}

function readLocale(key, fallback) {
    const value = readString(key, fallback);

    try {
        return Intl.getCanonicalLocales(value)[0];
    } catch {
        addError(key, 'Invalid locale.');

        return fallback;
    }
}

function readCurrency(key, fallback = 'KES') {
    const value = readString(
        key,
        fallback,
    ).toUpperCase();

    if (!Intl.supportedValuesOf('currency').includes(value)) {
        addError(key, 'Invalid supported currency code.');

        return fallback;
    }

    return value;
}

function readCountry(key, fallback = 'KE') {
    const value = readString(
        key,
        fallback,
    ).toUpperCase();

    if (!/^[A-Z]{2}$/.test(value)) {
        addError(
            key,
            'Must be a two-letter country code.',
        );

        return fallback;
    }

    return value;
}

function readEmail(key, fallback = '') {
    const value = readString(key, fallback, {
        maxLength: 254,
    });

    if (
        value
        && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    ) {
        addError(key, 'Invalid email address.');
    }

    return value;
}

function readIdentifier(key, fallback) {
    const value = readString(key, fallback);

    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(value)) {
        addError(key, 'Invalid identifier.');

        return fallback;
    }

    return value;
}

function readHeaderName(key, fallback) {
    const value = readString(
        key,
        fallback,
    ).toLowerCase();

    if (!/^[a-z0-9!#$%&'*+.^_`|~-]+$/.test(value)) {
        addError(key, 'Invalid HTTP header name.');

        return fallback;
    }

    return value;
}

function readApiPrefix(key, fallback) {
    const value = readString(key, fallback);

    if (!/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(value)) {
        addError(key, 'Invalid API path prefix.');

        return fallback;
    }

    return value;
}

function readBodyLimit(key, fallback) {
    const value = readString(key, fallback);

    if (!/^[1-9]\d*(b|kb|mb)$/i.test(value)) {
        addError(key, 'Invalid request body size limit.');

        return fallback;
    }

    const match = value.match(/^(\d+)(b|kb|mb)$/i);

    const multipliers = {
        b: 1,
        kb: 1024,
        mb: 1024 * 1024,
    };

    const bytes = Number(match[1])
        * multipliers[match[2].toLowerCase()];

    if (!Number.isSafeInteger(bytes) || bytes > 10 * 1024 * 1024) {
        addError(key, 'Must not exceed 10 MB.');

        return fallback;
    }

    return value;
}

function requireDependency(
    enabled,
    dependency,
    key,
    dependencyKey,
) {
    if (enabled && !dependency) {
        addError(
            key,
            `Requires ${dependencyKey}=true.`,
        );
    }
}

function validatePageSizes(
    defaultSize,
    maxSize,
    key,
) {
    if (defaultSize > maxSize) {
        addError(
            key,
            'Default page size cannot exceed maximum page size.',
        );
    }
}

function deepFreeze(value) {
    if (
        value
        && typeof value === 'object'
        && !Object.isFrozen(value)
    ) {
        for (const child of Object.values(value)) {
            deepFreeze(child);
        }

        Object.freeze(value);
    }

    return value;
}

// ==================================================
// 1. APPLICATION
// ==================================================

export const NODE_ENV = readEnum(
    'NODE_ENV',
    'development',
    ['development', 'test', 'production'],
);

export const IS_DEVELOPMENT = NODE_ENV === 'development';
export const IS_TEST = NODE_ENV === 'test';
export const IS_PRODUCTION = NODE_ENV === 'production';

export const appConfig = deepFreeze({
    name: readString(
        'APP_NAME',
        'SUE Books, Wellness & Growth',
    ),

    version: readString('APP_VERSION', '1.0.0'),

    environment: NODE_ENV,

    isDevelopment: IS_DEVELOPMENT,
    isTest: IS_TEST,
    isProduction: IS_PRODUCTION,

    host: readString('APP_HOST', '127.0.0.1'),

    port: readInteger('APP_PORT', 5000, {
        min: 1,
        max: 65535,
    }),

    url: readUrl(
        'APP_URL',
        'http://localhost:5000',
        {
            required: true,
            httpsOnly: IS_PRODUCTION,
        },
    ),

    locale: readLocale('APP_LOCALE', 'en-KE'),

    timezone: readTimezone(
        'APP_TIMEZONE',
        'Africa/Nairobi',
    ),

    currency: readCurrency('APP_CURRENCY', 'KES'),

    country: readCountry('APP_COUNTRY', 'KE'),
});

// ==================================================
// 2. API CONFIGURATION
// ==================================================

export const apiConfig = deepFreeze({
    prefix: readApiPrefix(
        'API_PREFIX',
        '/api/v1',
    ),

    requestTimeoutMs: readInteger(
        'API_REQUEST_TIMEOUT_MS',
        30000,
        {
            min: 1000,
            max: 120000,
        },
    ),

    bodyLimit: readBodyLimit(
        'API_BODY_LIMIT',
        '1mb',
    ),

    defaultPageSize: readInteger(
        'API_DEFAULT_PAGE_SIZE',
        12,
        {
            min: 1,
            max: 100,
        },
    ),

    maxPageSize: readInteger(
        'API_MAX_PAGE_SIZE',
        100,
        {
            min: 1,
            max: 100,
        },
    ),
});

// ==================================================
// 3. FRONTEND, ADMIN AND CORS
// ==================================================

export const frontendConfig = deepFreeze({
    url: readUrl(
        'FRONTEND_URL',
        'http://localhost:5173',
        {
            required: true,
            originOnly: true,
            httpsOnly: IS_PRODUCTION,
        },
    ),

    adminUrl: readUrl(
        'ADMIN_URL',
        'http://localhost:5174',
        {
            originOnly: true,
            httpsOnly: IS_PRODUCTION,
        },
    ),
});

export const corsConfig = deepFreeze({
    allowedOrigins: readOriginList(
        'CORS_ALLOWED_ORIGINS',
        [
            'http://localhost:5173',
            'http://localhost:5174',
        ],
    ),

    allowCredentials: readBoolean(
        'CORS_ALLOW_CREDENTIALS',
        true,
    ),

    maxAgeSeconds: readInteger(
        'CORS_MAX_AGE_SECONDS',
        600,
        {
            min: 0,
            max: 86400,
        },
    ),

    allowedMethods: [
        'GET',
        'HEAD',
        'POST',
        'PUT',
        'PATCH',
        'DELETE',
        'OPTIONS',
    ],
});

// ==================================================
// 4. MYSQL DATABASE
// ==================================================

export const databaseConfig = deepFreeze({
    host: readString('DB_HOST', '127.0.0.1', {
        required: true,
    }),

    port: readInteger('DB_PORT', 3306, {
        min: 1,
        max: 65535,
    }),

    name: readIdentifier('DB_NAME', 'sue'),

    user: readString('DB_USER', 'sue_app', {
        required: true,
    }),

    password: readString('DB_PASSWORD', '', {
        required: IS_PRODUCTION,
        trim: false,
    }),

    connectionLimit: readInteger(
        'DB_CONNECTION_LIMIT',
        10,
        {
            min: 1,
            max: 100,
        },
    ),

    maxIdle: readInteger(
        'DB_MAX_IDLE',
        10,
        {
            min: 0,
            max: 100,
        },
    ),

    idleTimeoutMs: readInteger(
        'DB_IDLE_TIMEOUT_MS',
        60000,
        {
            min: 1000,
            max: 3600000,
        },
    ),

    connectTimeoutMs: readInteger(
        'DB_CONNECT_TIMEOUT_MS',
        10000,
        {
            min: 1000,
            max: 120000,
        },
    ),

    queueLimit: readInteger(
        'DB_QUEUE_LIMIT',
        100,
        {
            min: 0,
            max: 10000,
        },
    ),

    waitForConnections: readBoolean(
        'DB_WAIT_FOR_CONNECTIONS',
        true,
    ),

    charset: readEnum(
        'DB_CHARSET',
        'utf8mb4',
        ['utf8mb4'],
    ),

    timezone: readEnum(
        'DB_TIMEZONE',
        'Z',
        ['Z'],
    ),

    ssl: {
        enabled: readBoolean(
            'DB_SSL_ENABLED',
            false,
        ),

        rejectUnauthorized: readBoolean(
            'DB_SSL_REJECT_UNAUTHORIZED',
            true,
        ),

        caPath: readString('DB_SSL_CA_PATH'),
    },
});

// ==================================================
// 5. SERVER SECURITY
// ==================================================

export const securityConfig = deepFreeze({
    trustProxy: readBoolean(
        'TRUST_PROXY',
        false,
    ),

    helmetEnabled: readBoolean(
        'HELMET_ENABLED',
        true,
    ),

    csrfEnabled: readBoolean(
        'CSRF_ENABLED',
        true,
    ),

    csrfHeaderName: readHeaderName(
        'CSRF_HEADER_NAME',
        'x-csrf-token',
    ),

    requestIdHeader: readHeaderName(
        'REQUEST_ID_HEADER',
        'x-request-id',
    ),

    exposeErrorStack: !IS_PRODUCTION
        && readBoolean(
            'EXPOSE_ERROR_STACK',
            false,
        ),
});

// ==================================================
// 6. SESSION MANAGEMENT
// ==================================================

export const sessionConfig = deepFreeze({
    secret: readString(
        'SESSION_SECRET',
        '',
        {
            trim: false,
        },
    ),

    cookieName: readString(
        'SESSION_COOKIE_NAME',
        'sue.sid',
    ),

    httpOnly: readBoolean(
        'SESSION_COOKIE_HTTP_ONLY',
        true,
    ),

    secure: readBoolean(
        'SESSION_COOKIE_SECURE',
        IS_PRODUCTION,
    ),

    sameSite: readEnum(
        'SESSION_COOKIE_SAME_SITE',
        'lax',
        ['strict', 'lax', 'none'],
    ),

    domain: readString(
        'SESSION_COOKIE_DOMAIN',
    ),

    path: readString(
        'SESSION_COOKIE_PATH',
        '/',
    ),

    maxAgeMs: readInteger(
        'SESSION_MAX_AGE_MS',
        86400000,
        {
            min: 60000,
            max: 2592000000,
        },
    ),

    rememberMeMaxAgeMs: readInteger(
        'SESSION_REMEMBER_ME_MAX_AGE_MS',
        2592000000,
        {
            min: 60000,
            max: 7776000000,
        },
    ),

    rolling: readBoolean(
        'SESSION_ROLLING',
        true,
    ),

    tableName: readIdentifier(
        'SESSION_TABLE_NAME',
        'customer_sessions',
    ),

    cleanupIntervalMs: readInteger(
        'SESSION_CLEANUP_INTERVAL_MS',
        900000,
        {
            min: 60000,
            max: 86400000,
        },
    ),
});

// ==================================================
// 7. CUSTOMER AUTHENTICATION
// ==================================================

export const authConfig = deepFreeze({
    enabled: readBoolean(
        'AUTH_ENABLED',
        false,
    ),

    registrationEnabled: readBoolean(
        'CUSTOMER_REGISTRATION_ENABLED',
        false,
    ),

    password: {
        minLength: readInteger(
            'PASSWORD_MIN_LENGTH',
            12,
            {
                min: 8,
                max: 72,
            },
        ),

        maxBytes: readInteger(
            'PASSWORD_MAX_BYTES',
            72,
            {
                min: 12,
                max: 72,
            },
        ),

        hashRounds: readInteger(
            'PASSWORD_HASH_ROUNDS',
            12,
            {
                min: 10,
                max: 15,
            },
        ),
    },

    emailVerification: {
        enabled: readBoolean(
            'EMAIL_VERIFICATION_ENABLED',
            false,
        ),

        codeLength: readInteger(
            'EMAIL_VERIFICATION_CODE_LENGTH',
            6,
            {
                min: 6,
                max: 8,
            },
        ),

        expiryMinutes: readInteger(
            'EMAIL_VERIFICATION_EXPIRY_MINUTES',
            15,
            {
                min: 1,
                max: 60,
            },
        ),

        maxAttempts: readInteger(
            'EMAIL_VERIFICATION_MAX_ATTEMPTS',
            5,
            {
                min: 1,
                max: 10,
            },
        ),

        resendSeconds: readInteger(
            'EMAIL_VERIFICATION_RESEND_SECONDS',
            60,
            {
                min: 30,
                max: 3600,
            },
        ),
    },

    phoneVerificationEnabled: readBoolean(
        'PHONE_VERIFICATION_ENABLED',
        false,
    ),

    passwordReset: {
        enabled: readBoolean(
            'PASSWORD_RESET_ENABLED',
            false,
        ),

        expiryMinutes: readInteger(
            'PASSWORD_RESET_EXPIRY_MINUTES',
            30,
            {
                min: 5,
                max: 120,
            },
        ),
    },

    maxLoginAttempts: readInteger(
        'AUTH_MAX_LOGIN_ATTEMPTS',
        5,
        {
            min: 1,
            max: 20,
        },
    ),

    lockoutMinutes: readInteger(
        'AUTH_LOCKOUT_MINUTES',
        15,
        {
            min: 1,
            max: 1440,
        },
    ),

    google: {
        enabled: readBoolean(
            'GOOGLE_AUTH_ENABLED',
            false,
        ),

        clientId: readString(
            'GOOGLE_CLIENT_ID',
        ),

        clientSecret: readString(
            'GOOGLE_CLIENT_SECRET',
            '',
            {
                trim: false,
            },
        ),
    },
});

// ==================================================
// 8. RATE LIMITING
// ==================================================

export const rateLimitConfig = deepFreeze({
    enabled: readBoolean(
        'RATE_LIMIT_ENABLED',
        true,
    ),

    general: {
        windowMs: readInteger(
            'RATE_LIMIT_WINDOW_MS',
            900000,
            {
                min: 1000,
            },
        ),

        maxRequests: readInteger(
            'RATE_LIMIT_MAX_REQUESTS',
            300,
            {
                min: 1,
            },
        ),
    },

    auth: {
        windowMs: readInteger(
            'AUTH_RATE_LIMIT_WINDOW_MS',
            900000,
            {
                min: 1000,
            },
        ),

        maxRequests: readInteger(
            'AUTH_RATE_LIMIT_MAX_REQUESTS',
            10,
            {
                min: 1,
            },
        ),
    },

    passwordReset: {
        windowMs: readInteger(
            'PASSWORD_RESET_RATE_LIMIT_WINDOW_MS',
            3600000,
            {
                min: 1000,
            },
        ),

        maxRequests: readInteger(
            'PASSWORD_RESET_RATE_LIMIT_MAX_REQUESTS',
            5,
            {
                min: 1,
            },
        ),
    },

    contact: {
        windowMs: readInteger(
            'CONTACT_RATE_LIMIT_WINDOW_MS',
            3600000,
            {
                min: 1000,
            },
        ),

        maxRequests: readInteger(
            'CONTACT_RATE_LIMIT_MAX_REQUESTS',
            5,
            {
                min: 1,
            },
        ),
    },

    newsletter: {
        windowMs: readInteger(
            'NEWSLETTER_RATE_LIMIT_WINDOW_MS',
            3600000,
            {
                min: 1000,
            },
        ),

        maxRequests: readInteger(
            'NEWSLETTER_RATE_LIMIT_MAX_REQUESTS',
            5,
            {
                min: 1,
            },
        ),
    },
});

// ==================================================
// 9. BOOKS
// ==================================================

export const booksConfig = deepFreeze({
    enabled: readBoolean(
        'BOOKS_ENABLED',
        true,
    ),

    searchEnabled: readBoolean(
        'BOOKS_SEARCH_ENABLED',
        true,
    ),

    filtersEnabled: readBoolean(
        'BOOKS_FILTERS_ENABLED',
        true,
    ),

    defaultPageSize: readInteger(
        'BOOKS_DEFAULT_PAGE_SIZE',
        12,
        {
            min: 1,
            max: 100,
        },
    ),

    maxPageSize: readInteger(
        'BOOKS_MAX_PAGE_SIZE',
        100,
        {
            min: 1,
            max: 100,
        },
    ),

    featuredLimit: readInteger(
        'BOOKS_FEATURED_LIMIT',
        8,
        {
            min: 1,
            max: 100,
        },
    ),

    relatedLimit: readInteger(
        'BOOKS_RELATED_LIMIT',
        4,
        {
            min: 1,
            max: 20,
        },
    ),

    lowStockThreshold: readInteger(
        'BOOKS_LOW_STOCK_THRESHOLD',
        5,
    ),

    wishlistEnabled: readBoolean(
        'BOOKS_WISHLIST_ENABLED',
        false,
    ),

    reviewsEnabled: readBoolean(
        'BOOKS_REVIEWS_ENABLED',
        false,
    ),
});

// ==================================================
// 10. WELLNESS PROGRAMS
// ==================================================

export const programsConfig = deepFreeze({
    enabled: readBoolean(
        'PROGRAMS_ENABLED',
        true,
    ),

    registrationEnabled: readBoolean(
        'PROGRAM_REGISTRATION_ENABLED',
        false,
    ),

    defaultPageSize: readInteger(
        'PROGRAMS_DEFAULT_PAGE_SIZE',
        9,
        {
            min: 1,
            max: 100,
        },
    ),

    maxPageSize: readInteger(
        'PROGRAMS_MAX_PAGE_SIZE',
        100,
        {
            min: 1,
            max: 100,
        },
    ),

    featuredLimit: readInteger(
        'PROGRAMS_FEATURED_LIMIT',
        3,
        {
            min: 1,
            max: 100,
        },
    ),

    relatedLimit: readInteger(
        'PROGRAMS_RELATED_LIMIT',
        3,
        {
            min: 1,
            max: 20,
        },
    ),

    deliveryFormats: {
        online: readBoolean(
            'PROGRAMS_ONLINE_ENABLED',
            true,
        ),

        inPerson: readBoolean(
            'PROGRAMS_IN_PERSON_ENABLED',
            true,
        ),

        hybrid: readBoolean(
            'PROGRAMS_HYBRID_ENABLED',
            true,
        ),
    },

    registrationExpiryMinutes: readInteger(
        'PROGRAM_REGISTRATION_EXPIRY_MINUTES',
        30,
        {
            min: 1,
            max: 1440,
        },
    ),
});

// ==================================================
// 11. BLOG
// ==================================================

export const blogConfig = deepFreeze({
    enabled: readBoolean(
        'BLOG_ENABLED',
        true,
    ),

    searchEnabled: readBoolean(
        'BLOG_SEARCH_ENABLED',
        true,
    ),

    commentsEnabled: readBoolean(
        'BLOG_COMMENTS_ENABLED',
        false,
    ),

    defaultPageSize: readInteger(
        'BLOG_DEFAULT_PAGE_SIZE',
        9,
        {
            min: 1,
            max: 100,
        },
    ),

    maxPageSize: readInteger(
        'BLOG_MAX_PAGE_SIZE',
        100,
        {
            min: 1,
            max: 100,
        },
    ),

    latestLimit: readInteger(
        'BLOG_LATEST_LIMIT',
        3,
        {
            min: 1,
            max: 100,
        },
    ),

    relatedLimit: readInteger(
        'BLOG_RELATED_LIMIT',
        3,
        {
            min: 1,
            max: 20,
        },
    ),
});

// ==================================================
// 12. SHOPPING CART
// ==================================================

export const cartConfig = deepFreeze({
    enabled: readBoolean(
        'CART_ENABLED',
        true,
    ),

    serverSyncEnabled: readBoolean(
        'CART_SERVER_SYNC_ENABLED',
        false,
    ),

    guestEnabled: readBoolean(
        'CART_GUEST_ENABLED',
        true,
    ),

    guestMergeEnabled: readBoolean(
        'CART_GUEST_MERGE_ENABLED',
        false,
    ),

    validationEnabled: readBoolean(
        'CART_VALIDATION_ENABLED',
        false,
    ),

    maxItemQuantity: readInteger(
        'CART_MAX_ITEM_QUANTITY',
        99,
        {
            min: 1,
            max: 999,
        },
    ),

    maxUniqueItems: readInteger(
        'CART_MAX_UNIQUE_ITEMS',
        50,
        {
            min: 1,
            max: 200,
        },
    ),

    guestExpiryDays: readInteger(
        'CART_GUEST_EXPIRY_DAYS',
        7,
        {
            min: 1,
            max: 365,
        },
    ),

    customerExpiryDays: readInteger(
        'CART_CUSTOMER_EXPIRY_DAYS',
        30,
        {
            min: 1,
            max: 365,
        },
    ),
});

// ==================================================
// 13. CHECKOUT
// ==================================================

export const checkoutConfig = deepFreeze({
    enabled: readBoolean(
        'CHECKOUT_ENABLED',
        false,
    ),

    guestEnabled: readBoolean(
        'GUEST_CHECKOUT_ENABLED',
        false,
    ),

    quoteExpiryMinutes: readInteger(
        'CHECKOUT_QUOTE_EXPIRY_MINUTES',
        15,
        {
            min: 1,
            max: 120,
        },
    ),

    requireTermsAcceptance: readBoolean(
        'CHECKOUT_REQUIRE_TERMS_ACCEPTANCE',
        true,
    ),

    previewEnabled: readBoolean(
        'CHECKOUT_PREVIEW_ENABLED',
        false,
    ),
});

// ==================================================
// 14. ORDERS
// ==================================================

export const ordersConfig = deepFreeze({
    enabled: readBoolean(
        'ORDERS_ENABLED',
        true,
    ),

    creationEnabled: readBoolean(
        'ORDER_CREATION_ENABLED',
        false,
    ),

    historyEnabled: readBoolean(
        'ORDER_HISTORY_ENABLED',
        false,
    ),

    trackingEnabled: readBoolean(
        'ORDER_TRACKING_ENABLED',
        false,
    ),

    cancellationEnabled: readBoolean(
        'ORDER_CANCELLATION_ENABLED',
        false,
    ),

    numberPrefix: readString(
        'ORDER_NUMBER_PREFIX',
        'SUE',
        {
            required: true,
            maxLength: 12,
        },
    ),

    defaultPageSize: readInteger(
        'ORDER_DEFAULT_PAGE_SIZE',
        10,
        {
            min: 1,
            max: 100,
        },
    ),

    maxPageSize: readInteger(
        'ORDER_MAX_PAGE_SIZE',
        100,
        {
            min: 1,
            max: 100,
        },
    ),

    pendingExpiryMinutes: readInteger(
        'ORDER_PENDING_EXPIRY_MINUTES',
        30,
        {
            min: 1,
            max: 1440,
        },
    ),

    inventoryReservationMinutes: readInteger(
        'ORDER_INVENTORY_RESERVATION_MINUTES',
        30,
        {
            min: 1,
            max: 1440,
        },
    ),
});

// ==================================================
// 15. COUPONS
// ==================================================

export const couponsConfig = deepFreeze({
    enabled: readBoolean(
        'COUPONS_ENABLED',
        false,
    ),

    codeMaxLength: readInteger(
        'COUPON_CODE_MAX_LENGTH',
        50,
        {
            min: 1,
            max: 100,
        },
    ),
});

// ==================================================
// 16. DELIVERY AND SHIPPING
// ==================================================

export const shippingConfig = deepFreeze({
    enabled: readBoolean(
        'SHIPPING_ENABLED',
        false,
    ),

    estimatesEnabled: readBoolean(
        'SHIPPING_ESTIMATES_ENABLED',
        false,
    ),

    country: readCountry(
        'SHIPPING_COUNTRY',
        'KE',
    ),

    currency: readCurrency(
        'SHIPPING_CURRENCY',
        'KES',
    ),

    pickupEnabled: readBoolean(
        'PICKUP_ENABLED',
        false,
    ),

    pickupLocation: readString(
        'PICKUP_LOCATION',
    ),

    quoteExpiryMinutes: readInteger(
        'DELIVERY_QUOTE_EXPIRY_MINUTES',
        15,
        {
            min: 1,
            max: 120,
        },
    ),
});

// ==================================================
// 17. PAYMENTS
// ==================================================

// Redacted diagnostics only; existing activation guards remain unchanged.
export const paymentProviderReadiness = inspectPaymentProviders(RAW_ENV);

const requestedPaymentConfig = {
    enabled: readBoolean(
        'PAYMENTS_ENABLED',
        false,
    ),

    sandboxEnabled: readBoolean(
        'PAYMENTS_SANDBOX_ENABLED',
        false,
    ),

    simulationEnabled: readBoolean(
        'PAYMENTS_SANDBOX_SIMULATION_ENABLED',
        false,
    ),

    mpesaEnabled: readBoolean(
        'MPESA_ENABLED',
        false,
    ),

    cardEnabled: readBoolean(
        'CARD_PAYMENTS_ENABLED',
        false,
    ),

    cashOnDeliveryEnabled: readBoolean(
        'CASH_ON_DELIVERY_ENABLED',
        false,
    ),

    methods: readList('PAYMENT_METHODS'),
};

export const paymentsConfig = deepFreeze({
    enabled: false,

    sandboxEnabled: !IS_PRODUCTION
        && requestedPaymentConfig.sandboxEnabled,

    simulationEnabled: !IS_PRODUCTION
        && requestedPaymentConfig.sandboxEnabled
        && requestedPaymentConfig.simulationEnabled,

    mpesaEnabled: false,
    cardEnabled: false,
    cashOnDeliveryEnabled: false,

    methods: [],

    referencePrefix: readString(
        'PAYMENT_REFERENCE_PREFIX',
        'SUEPAY',
        {
            required: true,
            maxLength: 16,
        },
    ),

    expiryMinutes: readInteger(
        'PAYMENT_EXPIRY_MINUTES',
        15,
        {
            min: 1,
            max: 120,
        },
    ),
});

// ==================================================
// 18. DYNAMIC CONTENT
// ==================================================

export const contentConfig = deepFreeze({
    enabled: readBoolean(
        'DYNAMIC_CONTENT_ENABLED',
        true,
    ),

    homepageEnabled: readBoolean(
        'HOMEPAGE_CONTENT_ENABLED',
        true,
    ),

    navigationEnabled: readBoolean(
        'NAVIGATION_CONTENT_ENABLED',
        false,
    ),

    footerEnabled: readBoolean(
        'FOOTER_CONTENT_ENABLED',
        false,
    ),

    previewEnabled: readBoolean(
        'CONTENT_PREVIEW_ENABLED',
        false,
    ),

    cacheTtlSeconds: readInteger(
        'CONTENT_CACHE_TTL_SECONDS',
        300,
        {
            min: 0,
            max: 86400,
        },
    ),

    legal: {
        requirePublication: readBoolean(
            'LEGAL_CONTENT_REQUIRE_PUBLICATION',
            true,
        ),

        requireVersion: readBoolean(
            'LEGAL_CONTENT_REQUIRE_VERSION',
            true,
        ),

        requireEffectiveDate: readBoolean(
            'LEGAL_CONTENT_REQUIRE_EFFECTIVE_DATE',
            true,
        ),
    },
});

// ==================================================
// 19. SUPPORT CENTRE
// ==================================================

export const supportConfig = deepFreeze({
    enabled: readBoolean(
        'SUPPORT_ENABLED',
        true,
    ),

    knowledgeBaseEnabled: readBoolean(
        'SUPPORT_KNOWLEDGE_BASE_ENABLED',
        true,
    ),

    faqEnabled: readBoolean(
        'SUPPORT_FAQ_ENABLED',
        true,
    ),

    contactEnabled: readBoolean(
        'SUPPORT_CONTACT_ENABLED',
        true,
    ),

    contactSubmissionEnabled: readBoolean(
        'SUPPORT_CONTACT_SUBMISSION_ENABLED',
        false,
    ),

    ticketsEnabled: readBoolean(
        'SUPPORT_TICKETS_ENABLED',
        false,
    ),

    attachmentsEnabled: readBoolean(
        'SUPPORT_ATTACHMENTS_ENABLED',
        false,
    ),

    liveChatEnabled: readBoolean(
        'SUPPORT_LIVE_CHAT_ENABLED',
        false,
    ),

    defaultPageSize: readInteger(
        'SUPPORT_DEFAULT_PAGE_SIZE',
        12,
        {
            min: 1,
            max: 100,
        },
    ),

    maxPageSize: readInteger(
        'SUPPORT_MAX_PAGE_SIZE',
        100,
        {
            min: 1,
            max: 100,
        },
    ),

    searchMaxLength: readInteger(
        'SUPPORT_SEARCH_MAX_LENGTH',
        200,
        {
            min: 1,
            max: 500,
        },
    ),
});

// ==================================================
// 20. NEWSLETTER
// ==================================================

export const newsletterConfig = deepFreeze({
    enabled: readBoolean(
        'NEWSLETTER_ENABLED',
        false,
    ),

    doubleOptIn: readBoolean(
        'NEWSLETTER_DOUBLE_OPT_IN',
        true,
    ),

    confirmationExpiryHours: readInteger(
        'NEWSLETTER_CONFIRMATION_EXPIRY_HOURS',
        24,
        {
            min: 1,
            max: 168,
        },
    ),
});

// ==================================================
// 21. EMAIL
// ==================================================

export const emailConfig = deepFreeze({
    enabled: readBoolean(
        'EMAIL_ENABLED',
        false,
    ),

    provider: readEnum(
        'EMAIL_PROVIDER',
        'smtp',
        ['smtp'],
    ),

    fromName: readString(
        'EMAIL_FROM_NAME',
        appConfig.name,
    ),

    fromAddress: readEmail(
        'EMAIL_FROM_ADDRESS',
    ),

    replyTo: readEmail(
        'EMAIL_REPLY_TO',
    ),

    smtp: {
        host: readString('SMTP_HOST'),

        port: readInteger(
            'SMTP_PORT',
            587,
            {
                min: 1,
                max: 65535,
            },
        ),

        secure: readBoolean(
            'SMTP_SECURE',
            false,
        ),

        requireTls: readBoolean(
            'SMTP_REQUIRE_TLS',
            true,
        ),

        user: readString('SMTP_USER'),

        password: readString(
            'SMTP_PASSWORD',
            '',
            {
                trim: false,
            },
        ),

        connectionTimeoutMs: readInteger(
            'SMTP_CONNECTION_TIMEOUT_MS',
            10000,
            {
                min: 1000,
                max: 120000,
            },
        ),
    },
});

// ==================================================
// 22. SMS
// ==================================================

export const smsConfig = deepFreeze({
    enabled: readBoolean(
        'SMS_ENABLED',
        false,
    ),

    provider: readString(
        'SMS_PROVIDER',
    ),

    senderId: readString(
        'SMS_SENDER_ID',
    ),
});

// ==================================================
// 23. MEDIA AND FILE STORAGE
// ==================================================

export const mediaConfig = deepFreeze({
    uploadsEnabled: readBoolean(
        'UPLOADS_ENABLED',
        false,
    ),

    uploadsDirectory: readString(
        'UPLOADS_DIRECTORY',
        'uploads',
        {
            required: true,
        },
    ),

    baseUrl: readUrl(
        'MEDIA_BASE_URL',
        '',
        {
            httpsOnly: IS_PRODUCTION,
        },
    ),

    cdnUrl: readUrl(
        'MEDIA_CDN_URL',
        '',
        {
            httpsOnly: IS_PRODUCTION,
        },
    ),

    maxImageSizeMb: readInteger(
        'MAX_IMAGE_SIZE_MB',
        5,
        {
            min: 1,
            max: 20,
        },
    ),

    maxAttachmentSizeMb: readInteger(
        'MAX_ATTACHMENT_SIZE_MB',
        10,
        {
            min: 1,
            max: 50,
        },
    ),

    allowedImageMimeTypes: readList(
        'ALLOWED_IMAGE_MIME_TYPES',
        [
            'image/jpeg',
            'image/png',
            'image/webp',
        ],
    ),
});

// ==================================================
// 24. BUSINESS INFORMATION
// ==================================================

export const businessConfig = deepFreeze({
    name: readString(
        'BUSINESS_NAME',
        appConfig.name,
    ),

    email: readEmail('BUSINESS_EMAIL'),

    phone: readString('BUSINESS_PHONE'),

    whatsapp: readString('BUSINESS_WHATSAPP'),

    location: readString('BUSINESS_LOCATION'),

    hours: readString('BUSINESS_HOURS'),
});

// ==================================================
// 25. SOCIAL MEDIA
// ==================================================

export const socialConfig = deepFreeze({
    instagram: readUrl(
        'SOCIAL_INSTAGRAM_URL',
        '',
        {
            httpsOnly: true,
        },
    ),

    facebook: readUrl(
        'SOCIAL_FACEBOOK_URL',
        '',
        {
            httpsOnly: true,
        },
    ),

    linkedin: readUrl(
        'SOCIAL_LINKEDIN_URL',
        '',
        {
            httpsOnly: true,
        },
    ),

    tiktok: readUrl(
        'SOCIAL_TIKTOK_URL',
        '',
        {
            httpsOnly: true,
        },
    ),

    youtube: readUrl(
        'SOCIAL_YOUTUBE_URL',
        '',
        {
            httpsOnly: true,
        },
    ),

    x: readUrl(
        'SOCIAL_X_URL',
        '',
        {
            httpsOnly: true,
        },
    ),
});

// ==================================================
// 26. SEO
// ==================================================

export const seoConfig = deepFreeze({
    siteUrl: readUrl(
        'SEO_SITE_URL',
        '',
        {
            httpsOnly: IS_PRODUCTION,
        },
    ),

    defaultTitle: readString(
        'SEO_DEFAULT_TITLE',
        'SUE | Books, Wellness & Growth',
    ),

    defaultDescription: readString(
        'SEO_DEFAULT_DESCRIPTION',
        'Discover books, wellness programs and resources for personal growth.',
    ),

    defaultOgImage: readUrl(
        'SEO_DEFAULT_OG_IMAGE',
        '',
        {
            httpsOnly: IS_PRODUCTION,
        },
    ),

    indexingEnabled: readBoolean(
        'SEO_INDEXING_ENABLED',
        false,
    ),
});

// ==================================================
// 27. LOGGING
// ==================================================

export const loggingConfig = deepFreeze({
    level: readEnum(
        'LOG_LEVEL',
        'info',
        [
            'debug',
            'info',
            'warn',
            'error',
            'silent',
        ],
    ),

    requestsEnabled: readBoolean(
        'LOG_REQUESTS',
        true,
    ),

    databaseQueriesEnabled: !IS_PRODUCTION
        && readBoolean(
            'LOG_DATABASE_QUERIES',
            false,
        ),

    errorStackEnabled: !IS_PRODUCTION
        && readBoolean(
            'LOG_ERROR_STACK',
            false,
        ),
});

// ==================================================
// 28. BACKGROUND JOBS
// ==================================================

export const jobsConfig = deepFreeze({
    enabled: readBoolean(
        'BACKGROUND_JOBS_ENABLED',
        false,
    ),

    sessionCleanup: {
        enabled: readBoolean(
            'SESSION_CLEANUP_JOB_ENABLED',
            false,
        ),

        intervalMs: readInteger(
            'SESSION_CLEANUP_JOB_INTERVAL_MS',
            900000,
            {
                min: 60000,
            },
        ),
    },

    cartCleanup: {
        enabled: readBoolean(
            'CART_CLEANUP_JOB_ENABLED',
            false,
        ),

        intervalMs: readInteger(
            'CART_CLEANUP_JOB_INTERVAL_MS',
            3600000,
            {
                min: 60000,
            },
        ),
    },

    orderExpiry: {
        enabled: readBoolean(
            'ORDER_EXPIRY_JOB_ENABLED',
            false,
        ),

        intervalMs: readInteger(
            'ORDER_EXPIRY_JOB_INTERVAL_MS',
            60000,
            {
                min: 1000,
            },
        ),
    },

    authCodeCleanup: {
        enabled: readBoolean(
            'AUTH_CODE_CLEANUP_JOB_ENABLED',
            false,
        ),

        intervalMs: readInteger(
            'AUTH_CODE_CLEANUP_JOB_INTERVAL_MS',
            900000,
            {
                min: 60000,
            },
        ),
    },
});

// ==================================================
// 29. MAINTENANCE
// ==================================================

export const maintenanceConfig = deepFreeze({
    enabled: readBoolean(
        'MAINTENANCE_MODE',
        false,
    ),

    message: readString(
        'MAINTENANCE_MESSAGE',
        'We are currently performing scheduled maintenance. Please check back shortly.',
    ),
});

// ==================================================
// 30. HEALTH AND SERVER LIFECYCLE
// ==================================================

export const healthConfig = deepFreeze({
    enabled: readBoolean(
        'HEALTH_CHECK_ENABLED',
        true,
    ),

    databaseEnabled: readBoolean(
        'HEALTH_CHECK_DATABASE',
        true,
    ),
});

export const serverConfig = deepFreeze({
    keepAliveTimeoutMs: readInteger(
        'SERVER_KEEP_ALIVE_TIMEOUT_MS',
        5000,
        {
            min: 1000,
            max: 120000,
        },
    ),

    headersTimeoutMs: readInteger(
        'SERVER_HEADERS_TIMEOUT_MS',
        60000,
        {
            min: 1000,
            max: 300000,
        },
    ),

    shutdownTimeoutMs: readInteger(
        'SERVER_SHUTDOWN_TIMEOUT_MS',
        10000,
        {
            min: 1000,
            max: 120000,
        },
    ),
});

// ==================================================
// CROSS-CONFIGURATION VALIDATION
// ==================================================

function validateConfiguration() {
    // Application host

    if (
        !isIP(appConfig.host)
        && appConfig.host !== 'localhost'
    ) {
        addError(
            'APP_HOST',
            'Must be an IP address or localhost.',
        );
    }

    // Pagination

    const paginationGroups = [
        ['API', apiConfig],
        ['BOOKS', booksConfig],
        ['PROGRAMS', programsConfig],
        ['BLOG', blogConfig],
        ['ORDER', ordersConfig],
        ['SUPPORT', supportConfig],
    ];

    for (const [key, config] of paginationGroups) {
        validatePageSizes(
            config.defaultPageSize,
            config.maxPageSize,
            `${key}_DEFAULT_PAGE_SIZE`,
        );
    }

    // Database

    if (
        databaseConfig.maxIdle
        > databaseConfig.connectionLimit
    ) {
        addError(
            'DB_MAX_IDLE',
            'Cannot exceed DB_CONNECTION_LIMIT.',
        );
    }

    // Session security

    if (
        sessionConfig.secret
        && Buffer.byteLength(
            sessionConfig.secret,
            'utf8',
        ) < 32
    ) {
        addError(
            'SESSION_SECRET',
            'Must contain at least 32 bytes.',
        );
    }

    if (
        (authConfig.enabled || IS_PRODUCTION)
        && !sessionConfig.secret
    ) {
        addError(
            'SESSION_SECRET',
            'A session secret is required.',
        );
    }

    if (
        sessionConfig.sameSite === 'none'
        && !sessionConfig.secure
    ) {
        addError(
            'SESSION_COOKIE_SAME_SITE',
            'SameSite=None requires a secure cookie.',
        );
    }

    if (!sessionConfig.httpOnly) {
        addError(
            'SESSION_COOKIE_HTTP_ONLY',
            'Session cookies must be HTTP-only.',
        );
    }

    if (
        sessionConfig.rememberMeMaxAgeMs
        < sessionConfig.maxAgeMs
    ) {
        addError(
            'SESSION_REMEMBER_ME_MAX_AGE_MS',
            'Cannot be shorter than the normal session duration.',
        );
    }

    if (!sessionConfig.path.startsWith('/')) {
        addError(
            'SESSION_COOKIE_PATH',
            'Must start with a forward slash.',
        );
    }

    if (
        !/^[A-Za-z0-9_.-]+$/.test(
            sessionConfig.cookieName,
        )
    ) {
        addError(
            'SESSION_COOKIE_NAME',
            'Invalid cookie name.',
        );
    }

    // Password configuration

    if (
        authConfig.password.minLength
        > authConfig.password.maxBytes
    ) {
        addError(
            'PASSWORD_MIN_LENGTH',
            'Cannot exceed PASSWORD_MAX_BYTES.',
        );
    }

    // Authentication dependencies

    requireDependency(
        authConfig.enabled,
        securityConfig.csrfEnabled,
        'AUTH_ENABLED',
        'CSRF_ENABLED',
    );

    requireDependency(
        authConfig.enabled,
        corsConfig.allowCredentials,
        'AUTH_ENABLED',
        'CORS_ALLOW_CREDENTIALS',
    );

    requireDependency(
        authConfig.registrationEnabled,
        authConfig.enabled,
        'CUSTOMER_REGISTRATION_ENABLED',
        'AUTH_ENABLED',
    );

    requireDependency(
        authConfig.emailVerification.enabled,
        authConfig.enabled,
        'EMAIL_VERIFICATION_ENABLED',
        'AUTH_ENABLED',
    );

    requireDependency(
        authConfig.emailVerification.enabled,
        emailConfig.enabled,
        'EMAIL_VERIFICATION_ENABLED',
        'EMAIL_ENABLED',
    );

    requireDependency(
        authConfig.passwordReset.enabled,
        authConfig.enabled,
        'PASSWORD_RESET_ENABLED',
        'AUTH_ENABLED',
    );

    requireDependency(
        authConfig.passwordReset.enabled,
        emailConfig.enabled,
        'PASSWORD_RESET_ENABLED',
        'EMAIL_ENABLED',
    );

    requireDependency(
        authConfig.phoneVerificationEnabled,
        authConfig.enabled,
        'PHONE_VERIFICATION_ENABLED',
        'AUTH_ENABLED',
    );

    requireDependency(
        authConfig.phoneVerificationEnabled,
        smsConfig.enabled,
        'PHONE_VERIFICATION_ENABLED',
        'SMS_ENABLED',
    );

    requireDependency(
        authConfig.google.enabled,
        authConfig.enabled,
        'GOOGLE_AUTH_ENABLED',
        'AUTH_ENABLED',
    );

    if (
        authConfig.google.enabled
        && (
            !authConfig.google.clientId
            || !authConfig.google.clientSecret
        )
    ) {
        addError(
            'GOOGLE_AUTH_ENABLED',
            'Google OAuth credentials are required.',
        );
    }

    // Books

    requireDependency(
        booksConfig.searchEnabled,
        booksConfig.enabled,
        'BOOKS_SEARCH_ENABLED',
        'BOOKS_ENABLED',
    );

    requireDependency(
        booksConfig.filtersEnabled,
        booksConfig.enabled,
        'BOOKS_FILTERS_ENABLED',
        'BOOKS_ENABLED',
    );

    requireDependency(
        booksConfig.wishlistEnabled,
        booksConfig.enabled,
        'BOOKS_WISHLIST_ENABLED',
        'BOOKS_ENABLED',
    );

    requireDependency(
        booksConfig.wishlistEnabled,
        authConfig.enabled,
        'BOOKS_WISHLIST_ENABLED',
        'AUTH_ENABLED',
    );

    requireDependency(
        booksConfig.reviewsEnabled,
        booksConfig.enabled,
        'BOOKS_REVIEWS_ENABLED',
        'BOOKS_ENABLED',
    );

    requireDependency(
        booksConfig.reviewsEnabled,
        authConfig.enabled,
        'BOOKS_REVIEWS_ENABLED',
        'AUTH_ENABLED',
    );

    // Programs

    requireDependency(
        programsConfig.registrationEnabled,
        programsConfig.enabled,
        'PROGRAM_REGISTRATION_ENABLED',
        'PROGRAMS_ENABLED',
    );

    requireDependency(
        programsConfig.registrationEnabled,
        authConfig.enabled,
        'PROGRAM_REGISTRATION_ENABLED',
        'AUTH_ENABLED',
    );

    // Blog

    requireDependency(
        blogConfig.searchEnabled,
        blogConfig.enabled,
        'BLOG_SEARCH_ENABLED',
        'BLOG_ENABLED',
    );

    requireDependency(
        blogConfig.commentsEnabled,
        blogConfig.enabled,
        'BLOG_COMMENTS_ENABLED',
        'BLOG_ENABLED',
    );

    requireDependency(
        blogConfig.commentsEnabled,
        authConfig.enabled,
        'BLOG_COMMENTS_ENABLED',
        'AUTH_ENABLED',
    );

    // Cart

    requireDependency(
        cartConfig.serverSyncEnabled,
        cartConfig.enabled,
        'CART_SERVER_SYNC_ENABLED',
        'CART_ENABLED',
    );

    requireDependency(
        cartConfig.guestEnabled,
        cartConfig.enabled,
        'CART_GUEST_ENABLED',
        'CART_ENABLED',
    );

    requireDependency(
        cartConfig.guestMergeEnabled,
        cartConfig.serverSyncEnabled,
        'CART_GUEST_MERGE_ENABLED',
        'CART_SERVER_SYNC_ENABLED',
    );

    requireDependency(
        cartConfig.guestMergeEnabled,
        authConfig.enabled,
        'CART_GUEST_MERGE_ENABLED',
        'AUTH_ENABLED',
    );

    requireDependency(
        cartConfig.guestMergeEnabled,
        cartConfig.guestEnabled,
        'CART_GUEST_MERGE_ENABLED',
        'CART_GUEST_ENABLED',
    );

    requireDependency(
        cartConfig.validationEnabled,
        cartConfig.enabled,
        'CART_VALIDATION_ENABLED',
        'CART_ENABLED',
    );

    // Checkout

    requireDependency(
        checkoutConfig.enabled,
        cartConfig.enabled,
        'CHECKOUT_ENABLED',
        'CART_ENABLED',
    );

    requireDependency(
        checkoutConfig.enabled,
        cartConfig.validationEnabled,
        'CHECKOUT_ENABLED',
        'CART_VALIDATION_ENABLED',
    );

    requireDependency(
        checkoutConfig.guestEnabled,
        checkoutConfig.enabled,
        'GUEST_CHECKOUT_ENABLED',
        'CHECKOUT_ENABLED',
    );

    requireDependency(
        checkoutConfig.guestEnabled,
        cartConfig.guestEnabled,
        'GUEST_CHECKOUT_ENABLED',
        'CART_GUEST_ENABLED',
    );

    // Orders

    requireDependency(
        ordersConfig.creationEnabled,
        ordersConfig.enabled,
        'ORDER_CREATION_ENABLED',
        'ORDERS_ENABLED',
    );

    requireDependency(
        ordersConfig.creationEnabled,
        checkoutConfig.enabled,
        'ORDER_CREATION_ENABLED',
        'CHECKOUT_ENABLED',
    );

    requireDependency(
        ordersConfig.historyEnabled,
        ordersConfig.enabled,
        'ORDER_HISTORY_ENABLED',
        'ORDERS_ENABLED',
    );

    requireDependency(
        ordersConfig.historyEnabled,
        authConfig.enabled,
        'ORDER_HISTORY_ENABLED',
        'AUTH_ENABLED',
    );

    requireDependency(
        ordersConfig.trackingEnabled,
        ordersConfig.enabled,
        'ORDER_TRACKING_ENABLED',
        'ORDERS_ENABLED',
    );

    requireDependency(
        ordersConfig.cancellationEnabled,
        ordersConfig.enabled,
        'ORDER_CANCELLATION_ENABLED',
        'ORDERS_ENABLED',
    );

    requireDependency(
        ordersConfig.cancellationEnabled,
        authConfig.enabled,
        'ORDER_CANCELLATION_ENABLED',
        'AUTH_ENABLED',
    );

    if (
        !/^[A-Z0-9]+$/.test(
            ordersConfig.numberPrefix,
        )
    ) {
        addError(
            'ORDER_NUMBER_PREFIX',
            'Must contain uppercase letters or numbers.',
        );
    }

    // Coupons

    requireDependency(
        couponsConfig.enabled,
        checkoutConfig.enabled,
        'COUPONS_ENABLED',
        'CHECKOUT_ENABLED',
    );

    // Shipping

    requireDependency(
        shippingConfig.estimatesEnabled,
        shippingConfig.enabled,
        'SHIPPING_ESTIMATES_ENABLED',
        'SHIPPING_ENABLED',
    );

    requireDependency(
        shippingConfig.pickupEnabled,
        shippingConfig.enabled,
        'PICKUP_ENABLED',
        'SHIPPING_ENABLED',
    );

    if (
        shippingConfig.pickupEnabled
        && !shippingConfig.pickupLocation
    ) {
        addError(
            'PICKUP_LOCATION',
            'Required when pickup is enabled.',
        );
    }

    if (
        shippingConfig.currency
        !== appConfig.currency
    ) {
        addError(
            'SHIPPING_CURRENCY',
            'Must match APP_CURRENCY.',
        );
    }

    // Payments

    if (
        requestedPaymentConfig.enabled
        || requestedPaymentConfig.mpesaEnabled
        || requestedPaymentConfig.cardEnabled
        || requestedPaymentConfig.cashOnDeliveryEnabled
        || requestedPaymentConfig.methods.length > 0
    ) {
        addError(
            'PAYMENTS_ENABLED',
            'Live payment methods are not implemented in this backend version.',
        );
    }

    requireDependency(
        requestedPaymentConfig.simulationEnabled,
        requestedPaymentConfig.sandboxEnabled,
        'PAYMENTS_SANDBOX_SIMULATION_ENABLED',
        'PAYMENTS_SANDBOX_ENABLED',
    );

    // Dynamic content

    const contentFeatures = [
        [
            contentConfig.homepageEnabled,
            'HOMEPAGE_CONTENT_ENABLED',
        ],
        [
            contentConfig.navigationEnabled,
            'NAVIGATION_CONTENT_ENABLED',
        ],
        [
            contentConfig.footerEnabled,
            'FOOTER_CONTENT_ENABLED',
        ],
        [
            contentConfig.previewEnabled,
            'CONTENT_PREVIEW_ENABLED',
        ],
    ];

    for (const [enabled, key] of contentFeatures) {
        requireDependency(
            enabled,
            contentConfig.enabled,
            key,
            'DYNAMIC_CONTENT_ENABLED',
        );
    }

    // Support

    requireDependency(
        supportConfig.enabled,
        contentConfig.enabled,
        'SUPPORT_ENABLED',
        'DYNAMIC_CONTENT_ENABLED',
    );

    const supportFeatures = [
        [
            supportConfig.knowledgeBaseEnabled,
            'SUPPORT_KNOWLEDGE_BASE_ENABLED',
        ],
        [
            supportConfig.faqEnabled,
            'SUPPORT_FAQ_ENABLED',
        ],
        [
            supportConfig.contactEnabled,
            'SUPPORT_CONTACT_ENABLED',
        ],
        [
            supportConfig.ticketsEnabled,
            'SUPPORT_TICKETS_ENABLED',
        ],
        [
            supportConfig.liveChatEnabled,
            'SUPPORT_LIVE_CHAT_ENABLED',
        ],
    ];

    for (const [enabled, key] of supportFeatures) {
        requireDependency(
            enabled,
            supportConfig.enabled,
            key,
            'SUPPORT_ENABLED',
        );
    }

    requireDependency(
        supportConfig.contactSubmissionEnabled,
        supportConfig.contactEnabled,
        'SUPPORT_CONTACT_SUBMISSION_ENABLED',
        'SUPPORT_CONTACT_ENABLED',
    );

    requireDependency(
        supportConfig.attachmentsEnabled,
        supportConfig.ticketsEnabled,
        'SUPPORT_ATTACHMENTS_ENABLED',
        'SUPPORT_TICKETS_ENABLED',
    );

    requireDependency(
        supportConfig.attachmentsEnabled,
        mediaConfig.uploadsEnabled,
        'SUPPORT_ATTACHMENTS_ENABLED',
        'UPLOADS_ENABLED',
    );

    // Newsletter

    if (
        newsletterConfig.enabled
        && newsletterConfig.doubleOptIn
        && !emailConfig.enabled
    ) {
        addError(
            'NEWSLETTER_ENABLED',
            'Double opt-in requires email delivery.',
        );
    }

    // Email

    if (emailConfig.enabled) {
        if (!emailConfig.fromAddress) {
            addError(
                'EMAIL_FROM_ADDRESS',
                'Required when email is enabled.',
            );
        }

        if (!emailConfig.smtp.host) {
            addError(
                'SMTP_HOST',
                'Required when email is enabled.',
            );
        }

        if (
            Boolean(emailConfig.smtp.user)
            !== Boolean(emailConfig.smtp.password)
        ) {
            addError(
                'SMTP_USER',
                'SMTP username and password must be configured together.',
            );
        }
    }

    // SMS

    if (smsConfig.enabled) {
        if (!smsConfig.provider) {
            addError(
                'SMS_PROVIDER',
                'Required when SMS is enabled.',
            );
        }

        if (!smsConfig.senderId) {
            addError(
                'SMS_SENDER_ID',
                'Required when SMS is enabled.',
            );
        }
    }

    // Media

    const supportedImageTypes = [
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    for (
        const mimeType
        of mediaConfig.allowedImageMimeTypes
    ) {
        if (!supportedImageTypes.includes(mimeType)) {
            addError(
                'ALLOWED_IMAGE_MIME_TYPES',
                'Contains an unsupported image format.',
            );
        }
    }

    if (
        mediaConfig.uploadsEnabled
        && mediaConfig.allowedImageMimeTypes.length === 0
    ) {
        addError(
            'ALLOWED_IMAGE_MIME_TYPES',
            'At least one image type is required.',
        );
    }

    // SEO

    if (seoConfig.indexingEnabled) {
        if (!IS_PRODUCTION) {
            addError(
                'SEO_INDEXING_ENABLED',
                'Indexing is permitted only in production.',
            );
        }

        if (!seoConfig.siteUrl) {
            addError(
                'SEO_SITE_URL',
                'Required when indexing is enabled.',
            );
        }
    }

    // Background jobs

    const jobFeatures = [
        [
            jobsConfig.sessionCleanup.enabled,
            'SESSION_CLEANUP_JOB_ENABLED',
        ],
        [
            jobsConfig.cartCleanup.enabled,
            'CART_CLEANUP_JOB_ENABLED',
        ],
        [
            jobsConfig.orderExpiry.enabled,
            'ORDER_EXPIRY_JOB_ENABLED',
        ],
        [
            jobsConfig.authCodeCleanup.enabled,
            'AUTH_CODE_CLEANUP_JOB_ENABLED',
        ],
    ];

    for (const [enabled, key] of jobFeatures) {
        requireDependency(
            enabled,
            jobsConfig.enabled,
            key,
            'BACKGROUND_JOBS_ENABLED',
        );
    }

    // Server lifecycle

    if (
        serverConfig.headersTimeoutMs
        <= serverConfig.keepAliveTimeoutMs
    ) {
        addError(
            'SERVER_HEADERS_TIMEOUT_MS',
            'Must exceed SERVER_KEEP_ALIVE_TIMEOUT_MS.',
        );
    }

    // Production safeguards

    if (IS_PRODUCTION) {
        validateProductionConfiguration();
    }
}

// ==================================================
// PRODUCTION VALIDATION
// ==================================================

function validateProductionConfiguration() {
    if (!securityConfig.helmetEnabled) {
        addError(
            'HELMET_ENABLED',
            'Must be enabled in production.',
        );
    }

    if (!securityConfig.csrfEnabled) {
        addError(
            'CSRF_ENABLED',
            'Must be enabled in production.',
        );
    }

    if (!rateLimitConfig.enabled) {
        addError(
            'RATE_LIMIT_ENABLED',
            'Must be enabled in production.',
        );
    }

    if (!sessionConfig.secure) {
        addError(
            'SESSION_COOKIE_SECURE',
            'Must be enabled in production.',
        );
    }

    if (
        Buffer.byteLength(
            sessionConfig.secret,
            'utf8',
        ) < 64
    ) {
        addError(
            'SESSION_SECRET',
            'Production requires at least 64 bytes.',
        );
    }

    if (
        databaseConfig.user.toLowerCase()
        === 'root'
    ) {
        addError(
            'DB_USER',
            'Use a dedicated application database account.',
        );
    }

    if (
        databaseConfig.ssl.enabled
        && !databaseConfig.ssl.rejectUnauthorized
    ) {
        addError(
            'DB_SSL_REJECT_UNAUTHORIZED',
            'Certificate verification is required.',
        );
    }

    const localDatabaseHosts = [
        'localhost',
        '127.0.0.1',
        '::1',
    ];

    if (
        !localDatabaseHosts.includes(
            databaseConfig.host,
        )
        && !databaseConfig.ssl.enabled
    ) {
        addError(
            'DB_SSL_ENABLED',
            'Remote production database connections require TLS.',
        );
    }

    if (corsConfig.allowedOrigins.length === 0) {
        addError(
            'CORS_ALLOWED_ORIGINS',
            'At least one trusted origin is required.',
        );
    }

    for (const origin of corsConfig.allowedOrigins) {
        if (!origin.startsWith('https://')) {
            addError(
                'CORS_ALLOWED_ORIGINS',
                'Production origins must use HTTPS.',
            );
        }
    }

    if (checkoutConfig.previewEnabled) {
        addError(
            'CHECKOUT_PREVIEW_ENABLED',
            'Checkout preview is not permitted in production.',
        );
    }

    if (contentConfig.previewEnabled) {
        addError(
            'CONTENT_PREVIEW_ENABLED',
            'Public content preview is not permitted in production.',
        );
    }

    if (
        requestedPaymentConfig.sandboxEnabled
        || requestedPaymentConfig.simulationEnabled
    ) {
        addError(
            'PAYMENTS_SANDBOX_ENABLED',
            'Payment simulation is not permitted in production.',
        );
    }

    if (
        !contentConfig.legal.requirePublication
        || !contentConfig.legal.requireVersion
        || !contentConfig.legal.requireEffectiveDate
    ) {
        addError(
            'LEGAL_CONTENT_REQUIRE_PUBLICATION',
            'All legal publication safeguards must remain enabled.',
        );
    }

    if (
        emailConfig.enabled
        && !emailConfig.smtp.secure
        && !emailConfig.smtp.requireTls
    ) {
        addError(
            'SMTP_REQUIRE_TLS',
            'Production email delivery requires TLS.',
        );
    }
}

// ==================================================
// VALIDATE BEFORE EXPORTING
// ==================================================

validateConfiguration();

if (errors.length > 0) {
    const message = [
        'Invalid SUE backend environment configuration:',
        ...errors.map((error) => ` - ${error}`),
    ].join('\n');

    const error = new Error(message);

    error.name = 'EnvironmentConfigurationError';
    error.code = 'INVALID_ENVIRONMENT_CONFIGURATION';

    throw error;
}

// ==================================================
// PUBLIC CONFIGURATION
// ==================================================

export function getPublicConfiguration() {
    return {
        application: {
            name: appConfig.name,
            version: appConfig.version,
            locale: appConfig.locale,
            timezone: appConfig.timezone,
            currency: appConfig.currency,
            country: appConfig.country,
        },

        business: {
            ...businessConfig,
        },

        social: {
            ...socialConfig,
        },

        features: {
            books: booksConfig.enabled,
            programs: programsConfig.enabled,
            blog: blogConfig.enabled,
            cart: cartConfig.enabled,
            authentication: authConfig.enabled,
            registration: authConfig.registrationEnabled,
            checkout: checkoutConfig.enabled,
            orders: ordersConfig.enabled,
            payments: paymentsConfig.enabled,
            shipping: shippingConfig.enabled,
            coupons: couponsConfig.enabled,
            content: contentConfig.enabled,
            support: supportConfig.enabled,
            newsletter: newsletterConfig.enabled,
        },

        maintenance: {
            enabled: maintenanceConfig.enabled,
            message: maintenanceConfig.enabled
                ? maintenanceConfig.message
                : '',
        },
    };
}

// ==================================================
// SAFE DIAGNOSTIC SUMMARY
// ==================================================

export function getConfigurationSummary() {
    return {
        environment: NODE_ENV,

        application: {
            name: appConfig.name,
            host: appConfig.host,
            port: appConfig.port,
            apiPrefix: apiConfig.prefix,
        },

        database: {
            configured: Boolean(
                databaseConfig.host
                && databaseConfig.name
                && databaseConfig.user,
            ),

            passwordConfigured: Boolean(
                databaseConfig.password,
            ),

            connectionLimit: databaseConfig.connectionLimit,

            sslEnabled: databaseConfig.ssl.enabled,
        },

        security: {
            helmetEnabled: securityConfig.helmetEnabled,
            csrfEnabled: securityConfig.csrfEnabled,
            rateLimitEnabled: rateLimitConfig.enabled,

            sessionSecretConfigured: Boolean(
                sessionConfig.secret,
            ),

            secureCookies: sessionConfig.secure,
        },

        features: getPublicConfiguration().features,

        services: {
            emailEnabled: emailConfig.enabled,
            smsEnabled: smsConfig.enabled,
            uploadsEnabled: mediaConfig.uploadsEnabled,
            backgroundJobsEnabled: jobsConfig.enabled,
        },
    };
}

// ==================================================
// CENTRAL CONFIGURATION EXPORT
// ==================================================

export const env = deepFreeze({
    nodeEnv: NODE_ENV,

    isDevelopment: IS_DEVELOPMENT,
    isTest: IS_TEST,
    isProduction: IS_PRODUCTION,

    app: appConfig,
    api: apiConfig,
    frontend: frontendConfig,
    cors: corsConfig,
    database: databaseConfig,
    security: securityConfig,
    session: sessionConfig,
    auth: authConfig,
    rateLimit: rateLimitConfig,
    books: booksConfig,
    programs: programsConfig,
    blog: blogConfig,
    cart: cartConfig,
    checkout: checkoutConfig,
    orders: ordersConfig,
    coupons: couponsConfig,
    shipping: shippingConfig,
    payments: paymentsConfig,
    content: contentConfig,
    support: supportConfig,
    newsletter: newsletterConfig,
    email: emailConfig,
    sms: smsConfig,
    media: mediaConfig,
    business: businessConfig,
    social: socialConfig,
    seo: seoConfig,
    logging: loggingConfig,
    jobs: jobsConfig,
    maintenance: maintenanceConfig,
    health: healthConfig,
    server: serverConfig,
});

export default env;


/* =========================================================
   SUE_CSRF_HEADER_COMPATIBILITY_GUARD

   The frontend and backend must use the same CSRF header.
   Reject incompatible configuration instead of silently
   accepting a header that the frontend cannot supply.
========================================================= */

if (
    typeof securityConfig.csrfHeaderName !== 'string'
    || securityConfig.csrfHeaderName.toLowerCase()
        !== 'x-csrf-token'
) {
    throw new Error(
        'Invalid CSRF header configuration. '
        + 'SUE requires X-CSRF-Token.',
    );
}
