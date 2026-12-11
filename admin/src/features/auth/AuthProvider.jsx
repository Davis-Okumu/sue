import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import { AuthContext } from './AuthContext.js'

import { authApi } from './auth.api.js'

import {
    getAdminSession,
    setAdminSession,
    clearAdminSession,
    clearAdminSessionIfCurrent,
    subscribeToAdminSession,
} from '../../services/session.service.js'

import {
    clearCsrfToken,
} from '../../services/csrf.service.js'

function validateAdminProfile(value) {
    if (
        !value ||
        typeof value !== 'object' ||
        typeof value.id !== 'string' ||
        !/^[1-9][0-9]*$/.test(value.id) ||
        typeof value.firstName !== 'string' ||
        typeof value.lastName !== 'string' ||
        typeof value.email !== 'string' ||
        value.status !== 'active'
    ) {
        throw new Error(
            'The server returned an invalid administrator profile.',
        )
    }

    return Object.freeze({
        id: value.id,
        firstName: value.firstName,
        lastName: value.lastName,
        email: value.email,
        status: value.status,
        lastLoginAt: value.lastLoginAt ?? null,
        createdAt: value.createdAt ?? null,
    })
}

export function AuthProvider({ children }) {
    const [admin, setAdmin] = useState(null)

    const [session, setSession] = useState(
        () => getAdminSession(),
    )

    const [status, setStatus] = useState('initializing')
    const [error, setError] = useState(null)
    const [busy, setBusy] = useState(false)

    const operationRef = useRef(0)
    const mutationRef = useRef(false)

    const restoreControllerRef = useRef(null)

    const resetState = useCallback((reason = 'logout') => {
        operationRef.current += 1

        restoreControllerRef.current?.abort()

        clearCsrfToken()

        setAdmin(null)
        setSession(null)
        setStatus('anonymous')

        if (
            reason === 'expired' ||
            reason === 'unauthorized'
        ) {
            setError(
                'Your session has expired. Please sign in again.',
            )
        } else {
            setError(null)
        }
    }, [])

    useEffect(() => {
        return subscribeToAdminSession(
            (nextSession, reason) => {
                setSession(nextSession)

                if (!nextSession) {
                    resetState(reason)
                }
            },
        )
    }, [resetState])

    const restoreSession = useCallback(async () => {
        restoreControllerRef.current?.abort()

        const operation = ++operationRef.current
        const existingSession = getAdminSession()

        if (!existingSession) {
            setAdmin(null)
            setSession(null)
            setStatus('anonymous')
            return null
        }

        const controller = new AbortController()

        restoreControllerRef.current = controller

        setAdmin(null)
        setStatus('initializing')
        setError(null)

        try {
            const result = await authApi.me({
                signal: controller.signal,
            })

            const profile = validateAdminProfile(
                result?.admin,
            )

            if (
                operation !== operationRef.current ||
                controller.signal.aborted
            ) {
                return null
            }

            const currentSession = getAdminSession()

            if (
                !currentSession ||
                currentSession.token !== existingSession.token
            ) {
                return null
            }

            setAdmin(profile)
            setSession(currentSession)
            setStatus('authenticated')

            return profile
        } catch (requestError) {
            if (
                operation !== operationRef.current ||
                controller.signal.aborted
            ) {
                return null
            }

            setAdmin(null)

            if (requestError?.status === 401) {
                clearAdminSessionIfCurrent(
                    existingSession.token,
                    'unauthorized',
                )

                setStatus('anonymous')
            } else {
                setStatus('unavailable')

                setError(
                    requestError?.message ||
                    'Unable to verify your administrator session.',
                )
            }

            return null
        } finally {
            if (
                restoreControllerRef.current === controller
            ) {
                restoreControllerRef.current = null
            }
        }
    }, [])

    useEffect(() => {
        void restoreSession()

        return () => {
            operationRef.current += 1

            restoreControllerRef.current?.abort()
        }
    }, [restoreSession])

    useEffect(() => {
        if (!session) {
            return undefined
        }

        const checkExpiry = () => {
            if (
                Date.parse(session.expiresAt) <= Date.now()
            ) {
                clearAdminSessionIfCurrent(
                    session.token,
                    'expired',
                )

                // getAdminSession also clears expired sessions.
                getAdminSession()
            }
        }

        const remaining = Math.max(
            0,
            Date.parse(session.expiresAt) - Date.now(),
        )

        const timeout = setTimeout(
            checkExpiry,
            remaining,
        )

        window.addEventListener('focus', checkExpiry)

        document.addEventListener(
            'visibilitychange',
            checkExpiry,
        )

        return () => {
            clearTimeout(timeout)

            window.removeEventListener(
                'focus',
                checkExpiry,
            )

            document.removeEventListener(
                'visibilitychange',
                checkExpiry,
            )
        }
    }, [session])

    const login = useCallback(async (credentials) => {
        if (mutationRef.current) {
            throw new Error(
                'An authentication operation is already in progress.',
            )
        }

        if (getAdminSession()) {
            throw new Error(
                'Sign out of the existing session first.',
            )
        }

        mutationRef.current = true

        restoreControllerRef.current?.abort()

        const operation = ++operationRef.current

        setBusy(true)
        setError(null)

        try {
            const result = await authApi.login(credentials)

            const profile = validateAdminProfile(
                result?.admin,
            )

            if (operation !== operationRef.current) {
                throw new Error(
                    'Authentication operation was superseded.',
                )
            }

            const nextSession = setAdminSession({
                token: result.token,
                tokenType: result.tokenType,
                expiresAt: result.expiresAt,
            })

            setSession(nextSession)
            setAdmin(profile)
            setStatus('authenticated')

            return profile
        } catch (requestError) {
            if (operation === operationRef.current) {
                setAdmin(null)
                setStatus('anonymous')

                setError(
                    requestError?.message ||
                    'Administrator login failed.',
                )
            }

            throw requestError
        } finally {
            mutationRef.current = false
            setBusy(false)
        }
    }, [])

    const logout = useCallback(async () => {
        if (mutationRef.current) {
            throw new Error(
                'An authentication operation is already in progress.',
            )
        }

        mutationRef.current = true

        operationRef.current += 1

        restoreControllerRef.current?.abort()

        setBusy(true)

        let serverRevoked = false
        let warning = null

        try {
            if (getAdminSession()) {
                const result = await authApi.logout()

                serverRevoked = result?.loggedOut === true

                if (!serverRevoked) {
                    warning =
                        'Server session revocation could not be confirmed.'
                }
            }
        } catch (requestError) {
            warning =
                requestError?.message ||
                'Server session revocation could not be confirmed.'
        } finally {
            clearAdminSession('logout')

            mutationRef.current = false

            setBusy(false)
        }

        return {
            loggedOut: true,
            serverRevoked,
            warning,
        }
    }, [])

    const changePassword = useCallback(
        async (passwords) => {
            if (mutationRef.current) {
                throw new Error(
                    'An authentication operation is already in progress.',
                )
            }

            if (!getAdminSession()) {
                throw new Error(
                    'Administrator authentication is required.',
                )
            }

            mutationRef.current = true

            setBusy(true)
            setError(null)

            try {
                const result =
                    await authApi.changePassword(passwords)

                if (
                    result?.passwordChanged !== true ||
                    result?.requiresLogin !== true
                ) {
                    throw new Error(
                        'Password change could not be confirmed.',
                    )
                }

                clearAdminSession('password_changed')

                return result
            } catch (requestError) {
                setError(
                    requestError?.message ||
                    'Unable to change the password.',
                )

                throw requestError
            } finally {
                mutationRef.current = false
                setBusy(false)
            }
        },
        [],
    )

    const clearError = useCallback(() => {
        setError(null)
    }, [])

    const value = useMemo(() => ({
        admin,

        status,
        error,
        busy,

        isAuthenticated:
            status === 'authenticated' &&
            admin !== null &&
            session !== null,

        isInitializing:
            status === 'initializing',

        isUnavailable:
            status === 'unavailable',

        expiresAt:
            session?.expiresAt ?? null,

        login,
        logout,
        changePassword,
        restoreSession,
        refreshProfile: restoreSession,
        clearError,
    }), [
        admin,
        session,
        status,
        error,
        busy,
        login,
        logout,
        changePassword,
        restoreSession,
        clearError,
    ])

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    )
}

export default AuthProvider
