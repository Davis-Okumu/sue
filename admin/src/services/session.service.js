import { APP_CONFIG } from '../config/app.config.js'

const STORAGE_KEY = APP_CONFIG.sessionStorageKey

const listeners = new Set()

let memorySession = null

function getStorage() {
    try {
        return window.sessionStorage
    } catch {
        return null
    }
}

function normalizeSession(value) {
    if (!value || typeof value !== 'object') {
        return null
    }

    if (
        typeof value.token !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(value.token)
    ) {
        return null
    }

    if (value.tokenType !== 'Bearer') {
        return null
    }

    if (typeof value.expiresAt !== 'string') {
        return null
    }

    const expiry = Date.parse(value.expiresAt)

    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
        return null
    }

    return Object.freeze({
        token: value.token,
        tokenType: 'Bearer',
        expiresAt: new Date(expiry).toISOString(),
    })
}

function notifyListeners(session, reason) {
    for (const listener of listeners) {
        try {
            listener(session, reason)
        } catch {
            // A subscriber must not prevent session cleanup.
        }
    }
}

function removeStoredSession() {
    try {
        getStorage()?.removeItem(STORAGE_KEY)
    } catch {
        // Memory state is still cleared.
    }
}

export function getAdminSession() {
    if (memorySession) {
        const valid = normalizeSession(memorySession)

        if (valid) {
            return valid
        }

        clearAdminSession('expired')
        return null
    }

    try {
        const raw = getStorage()?.getItem(STORAGE_KEY)

        if (!raw) {
            return null
        }

        const session = normalizeSession(JSON.parse(raw))

        if (!session) {
            removeStoredSession()
            return null
        }

        memorySession = session

        return session
    } catch {
        removeStoredSession()
        return null
    }
}

export function setAdminSession(value) {
    const session = normalizeSession(value)

    if (!session) {
        throw new Error('Invalid administrator session.')
    }

    memorySession = session

    try {
        getStorage()?.setItem(
            STORAGE_KEY,
            JSON.stringify(session),
        )
    } catch {
        // Continue with a memory-only session.
    }

    notifyListeners(session, 'authenticated')

    return session
}

export function clearAdminSession(reason = 'logout') {
    memorySession = null

    removeStoredSession()

    notifyListeners(null, reason)
}

export function clearAdminSessionIfCurrent(
    expectedToken,
    reason = 'unauthorized',
) {
    const session = getAdminSession()

    if (!session || session.token !== expectedToken) {
        return false
    }

    clearAdminSession(reason)

    return true
}

export function getAdminToken() {
    return getAdminSession()?.token ?? null
}

export function hasAdminSession() {
    return getAdminSession() !== null
}

export function getSessionRemainingMs() {
    const session = getAdminSession()

    if (!session) {
        return 0
    }

    return Math.max(
        0,
        Date.parse(session.expiresAt) - Date.now(),
    )
}

export function subscribeToAdminSession(listener) {
    if (typeof listener !== 'function') {
        throw new TypeError('Session listener must be a function.')
    }

    listeners.add(listener)

    return () => {
        listeners.delete(listener)
    }
}
