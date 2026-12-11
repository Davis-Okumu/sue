import {
    createHmac,
    timingSafeEqual,
} from 'node:crypto';

import {
    authConfig,
    sessionConfig,
} from '../../config/env.js';

import {
    queryMany,
    execute,
    withTransaction,
} from '../../config/database.js';

import {
    SESSION_KEYS,
    requireSession,
    getSessionId,
    getSessionCustomerId,
    getSessionMetadata,
    createCustomerSession,
    saveSession,
    destroySession,
    revokeStoredSession,
    updateSessionActivity,
} from '../../config/session.js';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    generateSecureToken,
} from '../../utils/password.js';

// ==================================================
// SESSION CONSTANTS
// ==================================================

export const SESSION_STATUSES = Object.freeze({
    AUTHENTICATED: 'authenticated',
    ANONYMOUS: 'anonymous',
    EXPIRED: 'expired',
    REVOKED: 'revoked',
});

export const SESSION_ERROR_CODES = Object.freeze({
    AUTH_DISABLED: 'AUTH_DISABLED',
    INVALID_SESSION: 'INVALID_SESSION',
    SESSION_EXPIRED: 'SESSION_EXPIRED',
    SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
    SESSION_REVOKED: 'SESSION_REVOKED',
    SESSION_CREATION_FAILED: 'SESSION_CREATION_FAILED',
    ACCOUNT_UNAVAILABLE: 'ACCOUNT_UNAVAILABLE',
    INVALID_SESSION_IDENTIFIER: 'INVALID_SESSION_IDENTIFIER',
});

const SESSION_REFERENCE_DOMAIN =
    'sue:customer-session-reference:v1';

const MAX_LISTED_SESSIONS = 100;

const SESSION_REFERENCE_PATTERN =
    /^ses_[a-f0-9]{64}$/u;

const GUEST_CART_TOKEN_PATTERN =
    /^[a-f0-9]{64}$/u;

// ==================================================
// FEATURE AVAILABILITY
// ==================================================

export function isSessionAuthenticationEnabled() {
    return authConfig.enabled === true;
}

function assertSessionAuthenticationEnabled() {
    if (!isSessionAuthenticationEnabled()) {
        throw ApiError.featureDisabled(
            'Customer authentication is currently unavailable.',
            SESSION_ERROR_CODES.AUTH_DISABLED,
        );
    }
}

// ==================================================
// CUSTOMER IDENTIFIER NORMALIZATION
// ==================================================

export function normalizeSessionCustomerId(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        throw new TypeError(
            'Invalid customer identifier.',
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        throw new TypeError(
            'Invalid customer identifier.',
        );
    }

    const id = String(value);

    if (
        !/^[1-9][0-9]{0,19}$/u.test(id)
        || BigInt(id) > 18446744073709551615n
    ) {
        throw new TypeError(
            'Invalid customer identifier.',
        );
    }

    return id;
}

// ==================================================
// AUTHENTICATION VERSION NORMALIZATION
// ==================================================

export function normalizeSessionAuthVersion(value) {
    const version = Number(value);

    if (
        !Number.isSafeInteger(version)
        || version < 1
        || version > 4294967295
    ) {
        throw new TypeError(
            'Invalid authentication version.',
        );
    }

    return version;
}

// ==================================================
// PUBLIC SESSION REFERENCES
// ==================================================

export function createSessionReference(sessionId) {
    if (
        typeof sessionId !== 'string'
        || sessionId.length === 0
        || sessionId.length > 128
    ) {
        throw new TypeError(
            'Invalid internal session identifier.',
        );
    }

    const digest = createHmac(
        'sha256',
        sessionConfig.secret,
    )
        .update(SESSION_REFERENCE_DOMAIN)
        .update('\u0000')
        .update(sessionId)
        .digest('hex');

    return `ses_${digest}`;
}

export function isValidSessionReference(value) {
    return (
        typeof value === 'string'
        && SESSION_REFERENCE_PATTERN.test(value)
    );
}

export function compareSessionReferences(
    first,
    second,
) {
    if (
        !isValidSessionReference(first)
        || !isValidSessionReference(second)
    ) {
        return false;
    }

    return timingSafeEqual(
        Buffer.from(first.slice(4), 'hex'),
        Buffer.from(second.slice(4), 'hex'),
    );
}

// ==================================================
// DATE NORMALIZATION
// ==================================================

function normalizeSessionDate(value) {
    if (
        value === undefined
        || value === null
        || value === ''
    ) {
        return null;
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    return date.toISOString();
}

function normalizeDatabaseExpiry(value) {
    const seconds = Number(value);

    if (
        !Number.isSafeInteger(seconds)
        || seconds <= 0
    ) {
        return null;
    }

    return normalizeSessionDate(
        seconds * 1000,
    );
}

function isExpiredDate(value) {
    if (!value) {
        return true;
    }

    const timestamp =
        new Date(value).getTime();

    return (
        !Number.isFinite(timestamp)
        || timestamp <= Date.now()
    );
}

// ==================================================
// GUEST CART PRESERVATION
// ==================================================

export function isValidGuestCartToken(value) {
    return (
        typeof value === 'string'
        && GUEST_CART_TOKEN_PATTERN.test(value)
    );
}

export function getGuestCartToken(req) {
    const token =
        req.session?.[SESSION_KEYS.GUEST_CART_TOKEN];

    return isValidGuestCartToken(token)
        ? token
        : null;
}

export async function ensureGuestCartToken(req) {
    const session = requireSession(req);

    const existingToken =
        getGuestCartToken(req);

    if (existingToken) {
        return existingToken;
    }

    const token = generateSecureToken(32);

    session[SESSION_KEYS.GUEST_CART_TOKEN] =
        token;

    await saveSession(req);

    return token;
}

export async function clearGuestCartToken(req) {
    const session = requireSession(req);

    delete session[
        SESSION_KEYS.GUEST_CART_TOKEN
    ];

    await saveSession(req);
}

// ==================================================
// CSRF TOKEN ROTATION
// ==================================================

export function rotateSessionSecurityToken(req) {
    const session = requireSession(req);

    const token = generateSecureToken(32);

    session[SESSION_KEYS.CSRF_TOKEN] =
        token;

    return token;
}

// ==================================================
// CUSTOMER AUTHENTICATION RECORD
// ==================================================

async function findSessionCustomer(customerId) {
    const id =
        normalizeSessionCustomerId(customerId);

    const rows = await queryMany(
        `
            SELECT
                id,
                first_name,
                last_name,
                email,
                status,
                email_verified_at,
                auth_version
            FROM customers
            WHERE id = ?
            LIMIT 1
        `,
        [id],
    );

    return rows[0] ?? null;
}

function assertCustomerAvailable(customer) {
    if (
        !customer
        || customer.status !== 'active'
    ) {
        throw ApiError.unauthorized(
            'Your account is currently unavailable.',
            SESSION_ERROR_CODES.ACCOUNT_UNAVAILABLE,
        );
    }

    if (
        authConfig.emailVerification.enabled
        && !customer.email_verified_at
    ) {
        throw ApiError.forbidden(
            'Please verify your email address before continuing.',
            'EMAIL_NOT_VERIFIED',
        );
    }

    return customer;
}

// ==================================================
// SESSION OWNERSHIP VALIDATION
// ==================================================

function requireSessionCustomerId(req) {
    const customerId =
        getSessionCustomerId(req);

    if (!customerId) {
        throw ApiError.unauthorized(
            'Please sign in to continue.',
        );
    }

    return normalizeSessionCustomerId(
        customerId,
    );
}

function getCurrentAuthVersion(req) {
    return normalizeSessionAuthVersion(
        req.session?.[SESSION_KEYS.AUTH_VERSION],
    );
}

// ==================================================
// AUTHENTICATION VERSION ENFORCEMENT
// ==================================================

export async function assertCurrentSessionValid(req) {
    assertSessionAuthenticationEnabled();

    const customerId =
        requireSessionCustomerId(req);

    const metadata =
        getSessionMetadata(req);

    if (
        !metadata.authenticated
        || isExpiredDate(metadata.expiresAt)
    ) {
        throw ApiError.unauthorized(
            'Your session has expired. Please sign in again.',
            SESSION_ERROR_CODES.SESSION_EXPIRED,
        );
    }

    const customer = assertCustomerAvailable(
        await findSessionCustomer(customerId),
    );

    const sessionVersion =
        getCurrentAuthVersion(req);

    const databaseVersion =
        normalizeSessionAuthVersion(
            customer.auth_version,
        );

    if (sessionVersion !== databaseVersion) {
        throw ApiError.unauthorized(
            'Your session is no longer valid. Please sign in again.',
            SESSION_ERROR_CODES.SESSION_REVOKED,
        );
    }

    return customer;
}

// ==================================================
// SERIALIZE PUBLIC CUSTOMER
// ==================================================

function serializeSessionCustomer(customer) {
    if (!customer) {
        return null;
    }

    return {
        id: String(customer.id),

        firstName: customer.first_name,

        lastName: customer.last_name,

        email: customer.email,

        status: customer.status,

        emailVerified:
            Boolean(customer.email_verified_at),
    };
}

// ==================================================
// CURRENT SESSION SERIALIZATION
// ==================================================

export function serializeCurrentSession(req) {
    const metadata =
        getSessionMetadata(req);

    if (!metadata.authenticated) {
        return null;
    }

    const sessionId =
        getSessionId(req);

    if (!sessionId) {
        return null;
    }

    return {
        id: createSessionReference(sessionId),

        current: true,

        isCurrent: true,

        status:
            SESSION_STATUSES.AUTHENTICATED,

        authenticatedAt:
            normalizeSessionDate(
                metadata.authenticatedAt,
            ),

        lastActivityAt:
            normalizeSessionDate(
                metadata.lastActivityAt,
            ),

        expiresAt:
            normalizeSessionDate(
                metadata.expiresAt,
            ),

        rememberMe:
            metadata.rememberMe === true,
    };
}

// ==================================================
// ANONYMOUS SESSION RESPONSE
// ==================================================

export function createGuestSessionResponse() {
    return {
        authenticated: false,

        status:
            SESSION_STATUSES.ANONYMOUS,

        customer: null,

        session: null,
    };
}

// ==================================================
// AUTHENTICATED SESSION RESPONSE
// ==================================================

export function createAuthenticatedSessionResponse(
    req,
    customer,
) {
    return {
        authenticated: true,

        status:
            SESSION_STATUSES.AUTHENTICATED,

        customer:
            serializeSessionCustomer(customer),

        session:
            serializeCurrentSession(req),
    };
}

// ==================================================
// CREATE AUTHENTICATED CUSTOMER SESSION
// ==================================================

export async function establishCustomerSession(
    req,
    customer,
    {
        rememberMe = false,
    } = {},
) {
    assertSessionAuthenticationEnabled();

    if (typeof rememberMe !== 'boolean') {
        throw ApiError.badRequest(
            'Invalid remember-me preference.',
        );
    }

    if (!customer?.id) {
        throw new TypeError(
            'A valid customer record is required.',
        );
    }

    const customerId =
        normalizeSessionCustomerId(customer.id);

    const currentCustomer =
        assertCustomerAvailable(
            await findSessionCustomer(customerId),
        );

    const suppliedVersion =
        normalizeSessionAuthVersion(
            customer.auth_version
            ?? customer.authVersion,
        );

    const currentVersion =
        normalizeSessionAuthVersion(
            currentCustomer.auth_version,
        );

    // Credentials must have been validated against
    // the same authentication version.

    if (suppliedVersion !== currentVersion) {
        throw ApiError.unauthorized(
            'Account credentials have changed. Please sign in again.',
        );
    }

    const guestCartToken =
        getGuestCartToken(req);

    try {
        // The shared session configuration regenerates
        // the session ID to prevent session fixation.

        await createCustomerSession(
            req,
            {
                customerId,

                rememberMe,

                authVersion:
                    currentVersion,
            },
        );

        // Preserve only explicitly approved guest
        // session data across session regeneration.

        if (guestCartToken) {
            req.session[
                SESSION_KEYS.GUEST_CART_TOKEN
            ] = guestCartToken;
        }

        const csrfToken =
            rotateSessionSecurityToken(req);

        await saveSession(req);

        return {
            ...createAuthenticatedSessionResponse(
                req,
                currentCustomer,
            ),

            csrfToken,
        };
    } catch (error) {
        // Do not leave a partially established
        // authenticated session after a failure.

        if (req.session) {
            await new Promise((resolve) => {
                req.session.destroy(() => {
                    resolve();
                });
            });
        }

        throw ApiError.internal(
            'Unable to establish a customer session.',
            {
                code:
                    SESSION_ERROR_CODES
                        .SESSION_CREATION_FAILED,

                cause: error,
            },
        );
    }
}

// ==================================================
// GET CURRENT CUSTOMER SESSION
// ==================================================

export async function getCurrentCustomerSession(
    req,
    res,
) {
    if (
        !isSessionAuthenticationEnabled()
        || !getSessionCustomerId(req)
    ) {
        return createGuestSessionResponse();
    }

    try {
        const customer =
            await assertCurrentSessionValid(req);

        return createAuthenticatedSessionResponse(
            req,
            customer,
        );
    } catch (error) {
        if (
            error?.status === 401
            || error?.status === 403
            || error?.statusCode === 401
            || error?.statusCode === 403
        ) {
            await destroySession(req, res);

            return createGuestSessionResponse();
        }

        throw error;
    }
}

// ==================================================
// REFRESH CUSTOMER SESSION
// ==================================================

export async function refreshCustomerSession(
    req,
    res,
) {
    let customer;

    try {
        customer =
            await assertCurrentSessionValid(req);
    } catch (error) {
        if (
            [401, 403].includes(
                error?.statusCode ?? error?.status,
            )
        ) {
            await destroySession(req, res);
        }

        throw error;
    }

    const session = requireSession(req);

    // Refresh the activity timestamp without
    // replacing the original authentication time.

    updateSessionActivity(
        req,
        {
            minimumIntervalMs: 0,
        },
    );

    session.touch();

    await saveSession(req);

    return createAuthenticatedSessionResponse(
        req,
        customer,
    );
}

// ==================================================
// SESSION STORAGE TABLE
// ==================================================

function getSessionTableName() {
    const name =
        sessionConfig.tableName;

    if (
        typeof name !== 'string'
        || !/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/u.test(name)
    ) {
        throw ApiError.internal(
            'Invalid session storage configuration.',
        );
    }

    return `\`${name}\``;
}

// ==================================================
// STORED SESSION DATA PARSING
// ==================================================

function parseStoredSessionData(value) {
    try {
        const data =
            typeof value === 'string'
                ? JSON.parse(value)
                : value;

        if (
            !data
            || typeof data !== 'object'
            || Array.isArray(data)
        ) {
            return null;
        }

        return data;
    } catch {
        return null;
    }
}

// ==================================================
// CUSTOMER SESSION QUERY
// ==================================================

async function findStoredCustomerSessions(
    customerId,
    {
        limit = MAX_LISTED_SESSIONS,
    } = {},
) {
    const id =
        normalizeSessionCustomerId(customerId);

    if (
        !Number.isSafeInteger(limit)
        || limit < 1
        || limit > MAX_LISTED_SESSIONS
    ) {
        throw new TypeError(
            'Invalid session query limit.',
        );
    }

    const table = getSessionTableName();

    return queryMany(
        `
            SELECT
                session_id,
                expires,
                data
            FROM ${table}
            WHERE expires > UNIX_TIMESTAMP()
              AND CASE
                    WHEN JSON_VALID(data)
                    THEN JSON_UNQUOTE(
                        JSON_EXTRACT(
                            data,
                            '$.customerId'
                        )
                    )
                    ELSE NULL
                  END = ?
            ORDER BY expires DESC, session_id ASC
            LIMIT ?
        `,
        [
            id,
            limit,
        ],
    );
}

// ==================================================
// STORED SESSION SERIALIZATION
// ==================================================

function serializeStoredSession(
    row,
    currentSessionId,
    currentAuthVersion,
) {
    const data =
        parseStoredSessionData(row.data);

    if (!data) {
        return null;
    }

    let authVersion;

    try {
        authVersion =
            normalizeSessionAuthVersion(
                data[SESSION_KEYS.AUTH_VERSION],
            );
    } catch {
        return null;
    }

    if (authVersion !== currentAuthVersion) {
        return null;
    }

    const expiresAt =
        normalizeDatabaseExpiry(row.expires);

    if (isExpiredDate(expiresAt)) {
        return null;
    }

    const authenticatedAt =
        normalizeSessionDate(
            data[SESSION_KEYS.AUTHENTICATED_AT],
        );

    if (!authenticatedAt) {
        return null;
    }

    const isCurrent =
        row.session_id === currentSessionId;

    return {
        id:
            createSessionReference(
                row.session_id,
            ),

        current: isCurrent,

        isCurrent,

        status:
            SESSION_STATUSES.AUTHENTICATED,

        authenticatedAt,

        lastActivityAt:
            normalizeSessionDate(
                data[SESSION_KEYS.LAST_ACTIVITY_AT],
            ),

        expiresAt,

        rememberMe:
            data[SESSION_KEYS.REMEMBER_ME] === true,
    };
}

// ==================================================
// LIST CUSTOMER SESSIONS
// ==================================================

export async function listCustomerSessions(req) {
    const customer =
        await assertCurrentSessionValid(req);

    const currentSessionId =
        getSessionId(req);

    const currentAuthVersion =
        normalizeSessionAuthVersion(
            customer.auth_version,
        );

    const rows =
        await findStoredCustomerSessions(
            customer.id,
        );

    const sessions = rows
        .map((row) => serializeStoredSession(
            row,
            currentSessionId,
            currentAuthVersion,
        ))
        .filter(Boolean)
        .sort((first, second) => {
            if (first.isCurrent !== second.isCurrent) {
                return first.isCurrent ? -1 : 1;
            }

            return (
                new Date(
                    second.lastActivityAt
                    ?? second.authenticatedAt,
                ).getTime()
                -
                new Date(
                    first.lastActivityAt
                    ?? first.authenticatedAt,
                ).getTime()
            );
        });

    return {
        sessions,

        total: sessions.length,

        limit: MAX_LISTED_SESSIONS,

        truncated:
            rows.length === MAX_LISTED_SESSIONS,
    };
}

// ==================================================
// RESOLVE OWNED SESSION REFERENCE
// ==================================================

async function findOwnedSession(
    customerId,
    reference,
) {
    if (!isValidSessionReference(reference)) {
        throw ApiError.badRequest(
            'Invalid session identifier.',
            SESSION_ERROR_CODES
                .INVALID_SESSION_IDENTIFIER,
        );
    }

    const rows =
        await findStoredCustomerSessions(
            customerId,
        );

    for (const row of rows) {
        const candidate =
            createSessionReference(
                row.session_id,
            );

        if (
            compareSessionReferences(
                candidate,
                reference,
            )
        ) {
            return row;
        }
    }

    return null;
}

// ==================================================
// REVOKE INDIVIDUAL CUSTOMER SESSION
// ==================================================

export async function revokeCustomerSession(
    req,
    res,
    id,
) {
    const customer =
        await assertCurrentSessionValid(req);

    const target =
        await findOwnedSession(
            customer.id,
            id,
        );

    if (!target) {
        throw ApiError.notFound(
            'The requested session was not found.',
            SESSION_ERROR_CODES.SESSION_NOT_FOUND,
        );
    }

    const currentSessionId =
        getSessionId(req);

    const revokedCurrentSession =
        target.session_id === currentSessionId;

    if (revokedCurrentSession) {
        await destroySession(req, res);
    } else {
        await revokeStoredSession(
            target.session_id,
        );
    }

    return {
        revoked: true,

        sessionId: id,

        revokedCurrentSession,

        requiresLogin:
            revokedCurrentSession,

        message:
            'The session has been successfully revoked.',
    };
}

// ==================================================
// LOGOUT CURRENT CUSTOMER SESSION
// ==================================================

export async function logoutCustomerSession(
    req,
    res,
) {
    await destroySession(req, res);

    return {
        ...createGuestSessionResponse(),

        loggedOut: true,

        message:
            'You have been successfully signed out.',
    };
}

// ==================================================
// INVALIDATE ALL CUSTOMER SESSIONS
// ==================================================

export async function invalidateAllCustomerSessions(
    customerId,
    {
        expectedAuthVersion = null,
    } = {},
) {
    const id =
        normalizeSessionCustomerId(customerId);

    const table =
        getSessionTableName();

    const result = await withTransaction(
        async (transaction) => {
            const customer =
                await transaction.queryOne(
                    `
                        SELECT
                            id,
                            auth_version
                        FROM customers
                        WHERE id = ?
                        FOR UPDATE
                    `,
                    [id],
                );

            if (!customer) {
                throw ApiError.notFound(
                    'Customer not found.',
                );
            }

            const currentVersion =
                normalizeSessionAuthVersion(
                    customer.auth_version,
                );

            if (
                expectedAuthVersion !== null
                && currentVersion !==
                normalizeSessionAuthVersion(
                    expectedAuthVersion,
                )
            ) {
                throw ApiError.unauthorized(
                    'Your session is no longer valid.',
                    SESSION_ERROR_CODES.SESSION_REVOKED,
                );
            }

            if (currentVersion === 4294967295) {
                throw ApiError.internal(
                    'Authentication version limit reached.',
                );
            }

            // Authentication version invalidation
            // protects against stale sessions being
            // written back by concurrent requests.

            await transaction.execute(
                `
                    UPDATE customers
                    SET
                        auth_version = auth_version + 1,
                        updated_at = UTC_TIMESTAMP()
                    WHERE id = ?
                `,
                [id],
            );

            const deletion =
                await transaction.execute(
                    `
                        DELETE FROM ${table}
                        WHERE CASE
                            WHEN JSON_VALID(data)
                            THEN JSON_UNQUOTE(
                                JSON_EXTRACT(
                                    data,
                                    '$.customerId'
                                )
                            )
                            ELSE NULL
                        END = ?
                    `,
                    [id],
                );

            return {
                invalidated: true,

                deletedSessions:
                    Number(
                        deletion.affectedRows ?? 0,
                    ),
            };
        },
    );

    return result;
}

// ==================================================
// LOGOUT ALL CUSTOMER SESSIONS
// ==================================================

export async function logoutAllCustomerSessions(
    req,
    res,
) {
    const customer =
        await assertCurrentSessionValid(req);

    const authVersion =
        getCurrentAuthVersion(req);

    const result =
        await invalidateAllCustomerSessions(
            customer.id,
            {
                expectedAuthVersion:
                    authVersion,
            },
        );

    await destroySession(req, res);

    return {
        ...createGuestSessionResponse(),

        loggedOut: true,

        allSessionsRevoked: true,

        revokedSessions:
            result.deletedSessions,

        requiresLogin: true,

        message:
            'You have been signed out from all devices.',
    };
}

// ==================================================
// EXPIRED SESSION CLEANUP
// ==================================================

// SUE_BOUNDED_SESSION_CLEANUP_V1

export async function cleanupExpiredCustomerSessions({
    limit = 1000,
} = {}) {
    if (
        !Number.isSafeInteger(limit)
        || limit < 1
        || limit > 10000
    ) {
        throw new TypeError(
            'Invalid expired session cleanup limit.',
        );
    }

    const table =
        getSessionTableName();

    const result = await execute(
        `
            DELETE FROM ${table}

            WHERE expires <= UNIX_TIMESTAMP()

            ORDER BY expires ASC

            LIMIT ?
        `,
        [limit],
    );

    const deleted = Number(
        result?.affectedRows,
    );

    if (
        !Number.isSafeInteger(deleted)
        || deleted < 0
        || deleted > limit
    ) {
        throw new Error(
            'Invalid expired session cleanup result.',
        );
    }

    return {
        deleted,
        deletedSessions: deleted,
    };
}

// ==================================================
// SAFE SESSION CONFIGURATION
// ==================================================

export function getCustomerSessionConfiguration() {
    return {
        enabled:
            isSessionAuthenticationEnabled(),

        persistent: true,

        storage: 'mysql',

        cookieName:
            sessionConfig.cookieName,

        cookieHttpOnly:
            sessionConfig.httpOnly,

        cookieSecure:
            sessionConfig.secure,

        cookieSameSite:
            sessionConfig.sameSite,

        rolling:
            sessionConfig.rolling,

        sessionMaxAgeMs:
            sessionConfig.maxAgeMs,

        rememberMeMaxAgeMs:
            sessionConfig.rememberMeMaxAgeMs,

        maximumListedSessions:
            MAX_LISTED_SESSIONS,

        sessionReferenceAlgorithm:
            'HMAC-SHA256',

        sessionFixationProtection: true,

        authenticationVersionEnforced: true,

        guestCartPreservation: true,

        individualSessionRevocation: true,

        logoutAllDevices: true,
    };
}

// ==================================================
// CENTRAL SESSION SERVICE EXPORT
// ==================================================

export const sessionService = Object.freeze({
    isSessionAuthenticationEnabled,

    normalizeSessionCustomerId,

    normalizeSessionAuthVersion,

    createSessionReference,

    isValidSessionReference,

    compareSessionReferences,

    isValidGuestCartToken,

    getGuestCartToken,

    ensureGuestCartToken,

    clearGuestCartToken,

    rotateSessionSecurityToken,

    assertCurrentSessionValid,

    serializeCurrentSession,

    createGuestSessionResponse,

    createAuthenticatedSessionResponse,

    establishCustomerSession,

    getCurrentCustomerSession,

    refreshCustomerSession,

    listCustomerSessions,

    revokeCustomerSession,

    logoutCustomerSession,

    invalidateAllCustomerSessions,

    logoutAllCustomerSessions,

    cleanupExpiredCustomerSessions,

    getCustomerSessionConfiguration,
});

export default sessionService;
