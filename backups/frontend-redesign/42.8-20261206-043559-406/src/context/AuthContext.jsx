
import {
    createContext,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import authService from '../services/auth.service.js'

import {
    isRequestCancelled,
} from '../services/api.js'

/* =========================================================
   SUE — CUSTOMER AUTHENTICATION CONTEXT
   ========================================================= */

export const AuthContext = createContext(null)

/* =========================================================
   CONSTANTS
   ========================================================= */

const AUTH_STATUS = Object.freeze({
    INITIALIZING: 'initializing',
    AUTHENTICATED: 'authenticated',
    GUEST: 'guest',
    ERROR: 'error',
})

const AUTH_EVENTS = Object.freeze({
    LOGIN: 'login',
    LOGOUT: 'logout',
    SESSION_EXPIRED: 'session_expired',
    PROFILE_UPDATED: 'profile_updated',
    PASSWORD_CHANGED: 'password_changed',
    PREFERENCES_UPDATED: 'preferences_updated',
})

const AUTH_CHANNEL_NAME = 'sue-auth-events'

const SESSION_CHECK_INTERVAL = 5 * 60 * 1000

const SESSION_CHECK_THROTTLE = 30 * 1000

const SERVICE_STATUS =
    authService.getAuthServiceStatus()

/* =========================================================
   INITIAL STATE
   ========================================================= */

function createInitialState() {
    return {
        status: AUTH_STATUS.INITIALIZING,

        customer: null,
        session: null,
        preferences: null,

        isInitialized: false,

        requiresEmailVerification: false,
        verificationEmail: '',

        error: null,
    }
}

function createGuestState() {
    return {
        status: AUTH_STATUS.GUEST,

        customer: null,
        session: null,
        preferences: null,

        isInitialized: true,

        requiresEmailVerification: false,
        verificationEmail: '',

        error: null,
    }
}

function createAuthenticatedState(result) {
    return {
        status: AUTH_STATUS.AUTHENTICATED,

        customer: result.customer,
        session: result.session ?? null,
        preferences: result.preferences ?? null,

        isInitialized: true,

        requiresEmailVerification: false,
        verificationEmail: '',

        error: null,
    }
}

function createVerificationState(result) {
    return {
        ...createGuestState(),

        requiresEmailVerification: true,

        verificationEmail:
            result.verificationEmail ?? '',
    }
}

/* =========================================================
   ERROR HELPERS
   ========================================================= */

function normalizeAuthError(error) {
    return {
        code:
            error?.code ||
            'AUTH_REQUEST_ERROR',

        status:
            error?.status ?? null,

        message:
            authService.getAuthErrorMessage(error),

        fields:
            error?.details?.fields ?? {},

        requestId:
            error?.requestId ?? null,
    }
}

function createBusyError() {
    const error = new Error(
        'Another authentication operation is in progress.'
    )

    error.code = 'AUTH_OPERATION_IN_PROGRESS'

    return error
}

function createCancelledError() {
    return new DOMException(
        'The authentication operation was cancelled.',
        'AbortError'
    )
}

/* =========================================================
   AUTHENTICATION PROVIDER
   ========================================================= */

export function AuthProvider({
    children,

    enableSessionChecks = true,
    enableCrossTabSync = true,
}) {
    const [state, setState] = useState(
        createInitialState
    )

    const [pendingOperation, setPendingOperation] =
        useState(null)

    const [operationError, setOperationError] =
        useState(null)

    const mountedRef = useRef(false)

    const stateRef = useRef(state)

    const operationRef = useRef(null)

    const sessionRequestRef = useRef(null)

    const generationRef = useRef(0)

    const channelRef = useRef(null)

    const lastSessionCheckRef = useRef(0)

    /* =====================================================
       STATE MANAGEMENT
       ===================================================== */

    const commitState = useCallback((nextState) => {
        if (!mountedRef.current) {
            return
        }

        stateRef.current = nextState

        setState(nextState)
    }, [])

    const updateState = useCallback((updater) => {
        const nextState = updater(
            stateRef.current
        )

        commitState(nextState)
    }, [commitState])

    const clearError = useCallback(() => {
        setOperationError(null)

        updateState((current) => ({
            ...current,
            error: null,
        }))
    }, [updateState])

    /* =====================================================
       CROSS-TAB EVENTS
       ===================================================== */

    const broadcastAuthEvent = useCallback((type) => {
        try {
            channelRef.current?.postMessage({
                type,
                timestamp: Date.now(),
            })
        } catch {
            // Cross-tab synchronization is optional.
        }
    }, [])

    /* =====================================================
       REQUEST INVALIDATION
       ===================================================== */

    const invalidateSessionRequests =
        useCallback(() => {
            generationRef.current += 1

            sessionRequestRef.current?.abort()

            sessionRequestRef.current = null
        }, [])

    const cancelActiveOperation =
        useCallback(() => {
            operationRef.current?.controller.abort()

            operationRef.current = null

            if (mountedRef.current) {
                setPendingOperation(null)
            }
        }, [])

    /* =====================================================
       AUTHENTICATION RESPONSE
       ===================================================== */

    const applyAuthResponse = useCallback((result) => {
        if (
            result?.authenticated === true &&
            result.customer
        ) {
            commitState(
                createAuthenticatedState(result)
            )

            return
        }

        if (result?.requiresEmailVerification) {
            commitState(
                createVerificationState(result)
            )

            return
        }

        commitState(
            createGuestState()
        )
    }, [commitState])

    /* =====================================================
       SESSION EXPIRATION
       ===================================================== */

    const handleSessionExpired = useCallback(({
        broadcast = true,
    } = {}) => {
        invalidateSessionRequests()

        cancelActiveOperation()

        commitState(
            createGuestState()
        )

        if (mountedRef.current) {
            setOperationError(null)
        }

        if (broadcast) {
            broadcastAuthEvent(
                AUTH_EVENTS.SESSION_EXPIRED
            )
        }
    }, [
        invalidateSessionRequests,
        cancelActiveOperation,
        commitState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       SESSION RESTORATION
       ===================================================== */

    const restoreSession = useCallback(async ({
        silent = false,
        force = false,
    } = {}) => {
        if (
            !mountedRef.current ||
            operationRef.current
        ) {
            return null
        }

        if (
            sessionRequestRef.current &&
            !force
        ) {
            return null
        }

        sessionRequestRef.current?.abort()

        const controller = new AbortController()

        sessionRequestRef.current = controller

        const generation = generationRef.current

        lastSessionCheckRef.current = Date.now()

        const isCurrentRequest = () =>
            mountedRef.current &&
            !controller.signal.aborted &&
            generation === generationRef.current &&
            sessionRequestRef.current === controller

        if (!silent) {
            updateState((current) => ({
                ...current,

                status: AUTH_STATUS.INITIALIZING,

                error: null,
            }))
        }

        try {
            const result =
                await authService.getCurrentSession({
                    signal: controller.signal,
                })

            if (!isCurrentRequest()) {
                return null
            }

            const wasAuthenticated =
                stateRef.current.status ===
                AUTH_STATUS.AUTHENTICATED

            const isAwaitingVerification =
                stateRef.current
                    .requiresEmailVerification

            if (
                !result.authenticated &&
                !result.requiresEmailVerification &&
                isAwaitingVerification
            ) {
                return result
            }

            applyAuthResponse(result)

            if (
                wasAuthenticated &&
                !result.authenticated
            ) {
                broadcastAuthEvent(
                    AUTH_EVENTS.SESSION_EXPIRED
                )
            }

            return result
        } catch (error) {
            if (
                isRequestCancelled(error) ||
                !isCurrentRequest()
            ) {
                return null
            }

            if (
                authService.isAuthenticationError(error)
            ) {
                commitState(
                    createGuestState()
                )

                return null
            }

            const normalizedError =
                normalizeAuthError(error)

            if (
                silent &&
                stateRef.current.isInitialized
            ) {
                updateState((current) => ({
                    ...current,

                    error: normalizedError,
                }))
            } else {
                commitState({
                    ...createGuestState(),

                    status: AUTH_STATUS.ERROR,

                    error: normalizedError,
                })
            }

            return null
        } finally {
            if (
                sessionRequestRef.current ===
                controller
            ) {
                sessionRequestRef.current = null
            }
        }
    }, [
        updateState,
        commitState,
        applyAuthResponse,
        broadcastAuthEvent,
    ])

    /* =====================================================
       AUTHENTICATION OPERATION RUNNER
       ===================================================== */

    const runOperation = useCallback(async (
        name,
        task,
        {
            requiresAuthentication = false,
            invalidateOnUnauthorized = false,
        } = {}
    ) => {
        if (!mountedRef.current) {
            throw createCancelledError()
        }

        if (operationRef.current) {
            throw createBusyError()
        }

        if (
            requiresAuthentication &&
            stateRef.current.status !==
            AUTH_STATUS.AUTHENTICATED
        ) {
            const error = new Error(
                'Please sign in to continue.'
            )

            error.status = 401
            error.code = 'UNAUTHENTICATED'

            throw error
        }

        invalidateSessionRequests()

        const controller = new AbortController()

        const operation = {
            name,
            controller,
        }

        operationRef.current = operation

        setPendingOperation(name)

        setOperationError(null)

        const assertCurrent = () => {
            if (
                !mountedRef.current ||
                controller.signal.aborted ||
                operationRef.current !== operation
            ) {
                throw createCancelledError()
            }
        }

        try {
            const result = await task({
                signal: controller.signal,
                assertCurrent,
            })

            assertCurrent()

            return result
        } catch (error) {
            if (
                !isRequestCancelled(error) &&
                mountedRef.current &&
                operationRef.current === operation
            ) {
                if (
                    invalidateOnUnauthorized &&
                    authService.isAuthenticationError(
                        error
                    )
                ) {
                    commitState(
                        createGuestState()
                    )

                    broadcastAuthEvent(
                        AUTH_EVENTS.SESSION_EXPIRED
                    )
                }

                setOperationError(
                    normalizeAuthError(error)
                )
            }

            throw error
        } finally {
            if (
                operationRef.current === operation
            ) {
                operationRef.current = null

                if (mountedRef.current) {
                    setPendingOperation(null)
                }
            }
        }
    }, [
        invalidateSessionRequests,
        commitState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       CUSTOMER LOGIN
       ===================================================== */

    const login = useCallback((payload) => {
        return runOperation(
            'login',

            async ({ signal, assertCurrent }) => {
                const result =
                    await authService.loginCustomer(
                        payload,
                        { signal }
                    )

                assertCurrent()

                applyAuthResponse(result)

                if (result.authenticated) {
                    broadcastAuthEvent(
                        AUTH_EVENTS.LOGIN
                    )
                }

                return result
            }
        )
    }, [
        runOperation,
        applyAuthResponse,
        broadcastAuthEvent,
    ])

    /* =====================================================
       CUSTOMER REGISTRATION
       ===================================================== */

    const register = useCallback((payload) => {
        return runOperation(
            'register',

            async ({ signal, assertCurrent }) => {
                const result =
                    await authService.registerCustomer(
                        payload,
                        { signal }
                    )

                assertCurrent()

                applyAuthResponse(result)

                if (result.authenticated) {
                    broadcastAuthEvent(
                        AUTH_EVENTS.LOGIN
                    )
                }

                return result
            }
        )
    }, [
        runOperation,
        applyAuthResponse,
        broadcastAuthEvent,
    ])

    /* =====================================================
       CUSTOMER LOGOUT
       ===================================================== */

    const logout = useCallback(() => {
        return runOperation(
            'logout',

            async ({ signal, assertCurrent }) => {
                await authService.logoutCustomer({
                    signal,
                })

                assertCurrent()

                commitState(
                    createGuestState()
                )

                broadcastAuthEvent(
                    AUTH_EVENTS.LOGOUT
                )

                return {
                    success: true,
                }
            }
        )
    }, [
        runOperation,
        commitState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       LOGOUT ALL SESSIONS
       ===================================================== */

    const logoutAll = useCallback(() => {
        return runOperation(
            'logoutAll',

            async ({ signal, assertCurrent }) => {
                await authService.logoutAllSessions({
                    signal,
                })

                assertCurrent()

                commitState(
                    createGuestState()
                )

                broadcastAuthEvent(
                    AUTH_EVENTS.LOGOUT
                )

                return {
                    success: true,
                }
            },

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [
        runOperation,
        commitState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       SESSION REFRESH
       ===================================================== */

    const refreshSession = useCallback(() => {
        return runOperation(
            'refreshSession',

            async ({ signal, assertCurrent }) => {
                const result =
                    await authService.refreshSession({
                        signal,
                    })

                assertCurrent()

                applyAuthResponse(result)

                if (!result.authenticated) {
                    broadcastAuthEvent(
                        AUTH_EVENTS.SESSION_EXPIRED
                    )
                }

                return result
            },

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [
        runOperation,
        applyAuthResponse,
        broadcastAuthEvent,
    ])

    /* =====================================================
       EMAIL VERIFICATION
       ===================================================== */

    const verifyEmail = useCallback((payload = {}) => {
        return runOperation(
            'verifyEmail',

            async ({ signal, assertCurrent }) => {
                const result =
                    await authService.verifyEmail(
                        {
                            ...payload,

                            email:
                                payload.email ||
                                stateRef.current
                                    .verificationEmail,
                        },
                        { signal }
                    )

                assertCurrent()

                applyAuthResponse(result)

                if (result.authenticated) {
                    broadcastAuthEvent(
                        AUTH_EVENTS.LOGIN
                    )
                }

                return result
            }
        )
    }, [
        runOperation,
        applyAuthResponse,
        broadcastAuthEvent,
    ])

    const resendVerificationCode =
        useCallback((email) => {
            return runOperation(
                'resendVerification',

                ({ signal }) =>
                    authService.resendVerificationCode(
                        email ||
                        stateRef.current.verificationEmail,
                        { signal }
                    )
            )
        }, [runOperation])

    const clearVerification = useCallback(() => {
        updateState((current) => ({
            ...current,

            requiresEmailVerification: false,

            verificationEmail: '',
        }))
    }, [updateState])

    /* =====================================================
       PASSWORD RECOVERY
       ===================================================== */

    const forgotPassword = useCallback((email) => {
        return runOperation(
            'forgotPassword',

            ({ signal }) =>
                authService.forgotPassword(
                    email,
                    { signal }
                )
        )
    }, [runOperation])

    const validatePasswordResetToken =
        useCallback((token, options = {}) => {
            return authService
                .validatePasswordResetToken(
                    token,
                    options
                )
        }, [])

    const resetPassword = useCallback((payload) => {
        return runOperation(
            'resetPassword',

            async ({ signal, assertCurrent }) => {
                const result =
                    await authService.resetPassword(
                        payload,
                        { signal }
                    )

                assertCurrent()

                commitState(
                    createGuestState()
                )

                broadcastAuthEvent(
                    AUTH_EVENTS.PASSWORD_CHANGED
                )

                return result
            }
        )
    }, [
        runOperation,
        commitState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       CUSTOMER PROFILE
       ===================================================== */

    const refreshCustomer = useCallback(() => {
        return runOperation(
            'refreshCustomer',

            async ({ signal, assertCurrent }) => {
                const customer =
                    await authService.getCustomerProfile({
                        signal,
                    })

                assertCurrent()

                updateState((current) => ({
                    ...current,
                    customer,
                }))

                return customer
            },

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [
        runOperation,
        updateState,
    ])

    const updateProfile = useCallback((payload) => {
        return runOperation(
            'updateProfile',

            async ({ signal, assertCurrent }) => {
                const customer =
                    await authService.updateCustomerProfile(
                        payload,
                        { signal }
                    )

                assertCurrent()

                updateState((current) => ({
                    ...current,
                    customer,
                }))

                broadcastAuthEvent(
                    AUTH_EVENTS.PROFILE_UPDATED
                )

                return customer
            },

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [
        runOperation,
        updateState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       CHANGE PASSWORD
       ===================================================== */

    const changePassword = useCallback((payload) => {
        return runOperation(
            'changePassword',

            async ({ signal, assertCurrent }) => {
                const result =
                    await authService.changePassword(
                        payload,
                        { signal }
                    )

                assertCurrent()

                if (result.requiresLogin) {
                    commitState(
                        createGuestState()
                    )
                }

                broadcastAuthEvent(
                    AUTH_EVENTS.PASSWORD_CHANGED
                )

                return result
            },

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [
        runOperation,
        commitState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       CUSTOMER PREFERENCES
       ===================================================== */

    const refreshPreferences = useCallback(() => {
        return runOperation(
            'refreshPreferences',

            async ({ signal, assertCurrent }) => {
                const preferences =
                    await authService
                        .getCustomerPreferences({
                            signal,
                        })

                assertCurrent()

                updateState((current) => ({
                    ...current,
                    preferences,
                }))

                return preferences
            },

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [
        runOperation,
        updateState,
    ])

    const updatePreferences =
        useCallback((payload) => {
            return runOperation(
                'updatePreferences',

                async ({ signal, assertCurrent }) => {
                    const preferences =
                        await authService
                            .updateCustomerPreferences(
                                payload,
                                { signal }
                            )

                    assertCurrent()

                    updateState((current) => ({
                        ...current,
                        preferences,
                    }))

                    broadcastAuthEvent(
                        AUTH_EVENTS.PREFERENCES_UPDATED
                    )

                    return preferences
                },

                {
                    requiresAuthentication: true,
                    invalidateOnUnauthorized: true,
                }
            )
        }, [
            runOperation,
            updateState,
            broadcastAuthEvent,
        ])

    /* =====================================================
       ACTIVE SESSIONS
       ===================================================== */

    const getSessions = useCallback(() => {
        return runOperation(
            'getSessions',

            ({ signal }) =>
                authService.getCustomerSessions({
                    signal,
                }),

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [runOperation])

    const revokeSession = useCallback((sessionId) => {
        return runOperation(
            'revokeSession',

            async ({ signal, assertCurrent }) => {
                const result =
                    await authService
                        .revokeCustomerSession(
                            sessionId,
                            { signal }
                        )

                assertCurrent()

                if (result.currentSessionRevoked) {
                    commitState(
                        createGuestState()
                    )

                    broadcastAuthEvent(
                        AUTH_EVENTS.LOGOUT
                    )
                }

                return result
            },

            {
                requiresAuthentication: true,
                invalidateOnUnauthorized: true,
            }
        )
    }, [
        runOperation,
        commitState,
        broadcastAuthEvent,
    ])

    /* =====================================================
       SESSION INITIALIZATION
       ===================================================== */

    useEffect(() => {
        mountedRef.current = true

        void restoreSession({
            force: true,
        })

        return () => {
            mountedRef.current = false

            generationRef.current += 1

            sessionRequestRef.current?.abort()

            sessionRequestRef.current = null

            operationRef.current?.controller.abort()

            operationRef.current = null
        }
    }, [restoreSession])

    /* =====================================================
       CROSS-TAB AUTHENTICATION SYNCHRONIZATION
       ===================================================== */

    useEffect(() => {
        if (
            !enableCrossTabSync ||
            !SERVICE_STATUS.available ||
            typeof BroadcastChannel === 'undefined'
        ) {
            return undefined
        }

        let channel

        try {
            channel = new BroadcastChannel(
                AUTH_CHANNEL_NAME
            )
        } catch {
            return undefined
        }

        channelRef.current = channel

        const handleMessage = (event) => {
            const type = event.data?.type

            switch (type) {
                case AUTH_EVENTS.LOGOUT:
                case AUTH_EVENTS.SESSION_EXPIRED:
                    handleSessionExpired({
                        broadcast: false,
                    })

                    break

                case AUTH_EVENTS.LOGIN:
                case AUTH_EVENTS.PASSWORD_CHANGED:
                case AUTH_EVENTS.PROFILE_UPDATED:
                case AUTH_EVENTS.PREFERENCES_UPDATED:
                    void restoreSession({
                        silent: true,
                        force: true,
                    })

                    break

                default:
                    break
            }
        }

        channel.addEventListener(
            'message',
            handleMessage
        )

        return () => {
            channel.removeEventListener(
                'message',
                handleMessage
            )

            channel.close()

            if (channelRef.current === channel) {
                channelRef.current = null
            }
        }
    }, [
        enableCrossTabSync,
        restoreSession,
        handleSessionExpired,
    ])

    /* =====================================================
       BACKGROUND SESSION CHECKS
       ===================================================== */

    useEffect(() => {
        if (
            !enableSessionChecks ||
            !SERVICE_STATUS.available
        ) {
            return undefined
        }

        const checkSession = () => {
            if (
                document.visibilityState !== 'visible' ||
                operationRef.current ||
                sessionRequestRef.current
            ) {
                return
            }

            const current = stateRef.current

            if (
                !current.isInitialized ||
                current.requiresEmailVerification
            ) {
                return
            }

            const elapsed =
                Date.now() -
                lastSessionCheckRef.current

            if (
                elapsed <
                SESSION_CHECK_THROTTLE
            ) {
                return
            }

            void restoreSession({
                silent: true,
            })
        }

        const interval = window.setInterval(
            checkSession,
            SESSION_CHECK_INTERVAL
        )

        window.addEventListener(
            'focus',
            checkSession
        )

        window.addEventListener(
            'online',
            checkSession
        )

        document.addEventListener(
            'visibilitychange',
            checkSession
        )

        return () => {
            window.clearInterval(interval)

            window.removeEventListener(
                'focus',
                checkSession
            )

            window.removeEventListener(
                'online',
                checkSession
            )

            document.removeEventListener(
                'visibilitychange',
                checkSession
            )
        }
    }, [
        enableSessionChecks,
        restoreSession,
    ])

    /* =====================================================
       DERIVED AUTHENTICATION STATE
       ===================================================== */

    const isAuthenticated =
        state.status ===
        AUTH_STATUS.AUTHENTICATED &&
        Boolean(state.customer)

    const isInitializing =
        !state.isInitialized ||
        state.status ===
        AUTH_STATUS.INITIALIZING

    const isGuest =
        state.status === AUTH_STATUS.GUEST

    const isSubmitting =
        pendingOperation !== null

    const isEmailVerified =
        state.customer?.emailVerified === true

    const isPhoneVerified =
        state.customer?.phoneVerified === true

    /* =====================================================
       PUBLIC CONTEXT VALUE
       ===================================================== */

    const contextValue = useMemo(() => ({
        /* Customer information */

        customer: state.customer,

        user: state.customer,

        session: state.session,

        preferences: state.preferences,

        /* Authentication state */

        status: state.status,

        isAuthenticated,

        isInitializing,

        isInitialized: state.isInitialized,

        isGuest,

        isLoading: isInitializing,

        isSubmitting,

        isEmailVerified,

        isPhoneVerified,

        pendingOperation,

        /* Verification */

        requiresEmailVerification:
            state.requiresEmailVerification,

        verificationEmail:
            state.verificationEmail,

        /* Errors */

        error:
            operationError ??
            state.error,

        operationError,

        sessionError: state.error,

        clearError,

        /* Service availability */

        authEnabled:
            SERVICE_STATUS.enabled,

        authAvailable:
            SERVICE_STATUS.available,

        isMock:
            SERVICE_STATUS.isMock,

        serviceStatus:
            SERVICE_STATUS,

        passwordPolicy:
            authService.getPasswordPolicy(),

        /* Authentication actions */

        login,

        signIn: login,

        register,

        signUp: register,

        logout,

        signOut: logout,

        logoutAll,

        /* Session actions */

        restoreSession,

        checkSession: restoreSession,

        refreshSession,

        handleSessionExpired,

        /* Verification actions */

        verifyEmail,

        resendVerificationCode,

        resendEmailVerification:
            resendVerificationCode,

        clearVerification,

        /* Password actions */

        forgotPassword,

        requestPasswordReset:
            forgotPassword,

        validatePasswordResetToken,

        resetPassword,

        changePassword,

        /* Customer profile */

        refreshCustomer,

        updateProfile,

        updateCustomerProfile:
            updateProfile,

        /* Customer preferences */

        refreshPreferences,

        updatePreferences,

        /* Session management */

        getSessions,

        revokeSession,

    }), [
        state,
        isAuthenticated,
        isInitializing,
        isGuest,
        isSubmitting,
        isEmailVerified,
        isPhoneVerified,
        pendingOperation,
        operationError,
        clearError,
        login,
        register,
        logout,
        logoutAll,
        restoreSession,
        refreshSession,
        handleSessionExpired,
        verifyEmail,
        resendVerificationCode,
        clearVerification,
        forgotPassword,
        validatePasswordResetToken,
        resetPassword,
        changePassword,
        refreshCustomer,
        updateProfile,
        refreshPreferences,
        updatePreferences,
        getSessions,
        revokeSession,
    ])

    /* =====================================================
       PROVIDER RENDER
       ===================================================== */

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
        </AuthContext.Provider>
    )
}

export default AuthProvider
