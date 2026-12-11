
import { useContext } from 'react'

import {
    AuthContext,
} from '../context/AuthContext.jsx'

/* =========================================================
   SUE — CUSTOMER AUTHENTICATION HOOKS
   Books • Wellness • Growth
   ========================================================= */

/* =========================================================
   PRIMARY AUTHENTICATION HOOK
   ========================================================= */

export function useAuth() {
    const context = useContext(AuthContext)

    if (context === null || context === undefined) {
        throw new Error(
            'useAuth must be used within an AuthProvider.'
        )
    }

    return context
}

/* =========================================================
   OPTIONAL AUTHENTICATION HOOK
   ========================================================= */

export function useOptionalAuth() {
    return useContext(AuthContext)
}

/* =========================================================
   CURRENT CUSTOMER
   ========================================================= */

export function useCustomer() {
    const {
        customer,
        isAuthenticated,
    } = useAuth()

    return isAuthenticated
        ? customer
        : null
}

/* =========================================================
   AUTHENTICATION STATUS
   ========================================================= */

export function useAuthStatus() {
    const {
        status,
        isAuthenticated,
        isInitializing,
        isInitialized,
        isGuest,
        isLoading,
        isSubmitting,
        isEmailVerified,
        isPhoneVerified,
        pendingOperation,
        requiresEmailVerification,
        verificationEmail,
        authEnabled,
        authAvailable,
        isMock,
        sessionError,
    } = useAuth()

    return {
        status,

        isAuthenticated,
        isInitializing,
        isInitialized,
        isGuest,

        isLoading,
        isSubmitting,

        isEmailVerified,
        isPhoneVerified,

        pendingOperation,

        requiresEmailVerification,
        verificationEmail,

        authEnabled,
        authAvailable,
        isMock,

        sessionError,
    }
}

/* =========================================================
   AUTHENTICATION ACTIONS
   ========================================================= */

export function useAuthActions() {
    const {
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

        clearError,
    } = useAuth()

    return {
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

        clearError,
    }
}

/* =========================================================
   CUSTOMER PROFILE
   ========================================================= */

export function useCustomerProfile() {
    const {
        customer,
        isAuthenticated,
        isInitializing,
        pendingOperation,
        operationError,
        refreshCustomer,
        updateProfile,
        clearError,
    } = useAuth()

    return {
        customer:
            isAuthenticated
                ? customer
                : null,

        isAuthenticated,
        isInitializing,

        isLoading:
            pendingOperation === 'refreshCustomer',

        isUpdating:
            pendingOperation === 'updateProfile',

        error: operationError,

        refreshCustomer,
        updateProfile,
        clearError,
    }
}

/* =========================================================
   CUSTOMER PREFERENCES
   ========================================================= */

export function useCustomerPreferences() {
    const {
        preferences,
        isAuthenticated,
        pendingOperation,
        operationError,
        refreshPreferences,
        updatePreferences,
        clearError,
    } = useAuth()

    return {
        preferences:
            isAuthenticated
                ? preferences
                : null,

        isAuthenticated,

        isLoading:
            pendingOperation === 'refreshPreferences',

        isUpdating:
            pendingOperation === 'updatePreferences',

        error: operationError,

        refreshPreferences,
        updatePreferences,
        clearError,
    }
}

/* =========================================================
   CUSTOMER SESSION MANAGEMENT
   ========================================================= */

export function useAuthSession() {
    const {
        session,
        isAuthenticated,
        isInitializing,
        pendingOperation,
        sessionError,
        operationError,

        restoreSession,
        refreshSession,
        handleSessionExpired,

        getSessions,
        revokeSession,

        logout,
        logoutAll,
    } = useAuth()

    return {
        session:
            isAuthenticated
                ? session
                : null,

        isAuthenticated,
        isInitializing,

        isRefreshing:
            pendingOperation === 'refreshSession',

        isLoadingSessions:
            pendingOperation === 'getSessions',

        isRevokingSession:
            pendingOperation === 'revokeSession',

        isLoggingOut:
            pendingOperation === 'logout' ||
            pendingOperation === 'logoutAll',

        error:
            operationError ??
            sessionError,

        restoreSession,
        refreshSession,
        handleSessionExpired,

        getSessions,
        revokeSession,

        logout,
        logoutAll,
    }
}

/* =========================================================
   EMAIL VERIFICATION
   ========================================================= */

export function useEmailVerification() {
    const {
        requiresEmailVerification,
        verificationEmail,
        isEmailVerified,
        pendingOperation,
        operationError,
        serviceStatus,

        verifyEmail,
        resendVerificationCode,
        clearVerification,
        clearError,
    } = useAuth()

    return {
        requiresEmailVerification,
        verificationEmail,
        isEmailVerified,

        isEnabled:
            serviceStatus.emailVerificationEnabled,

        isVerifying:
            pendingOperation === 'verifyEmail',

        isResending:
            pendingOperation === 'resendVerification',

        error: operationError,

        verifyEmail,
        resendVerificationCode,
        clearVerification,
        clearError,
    }
}

/* =========================================================
   PASSWORD MANAGEMENT
   ========================================================= */

export function usePasswordManagement() {
    const {
        passwordPolicy,
        serviceStatus,
        pendingOperation,
        operationError,

        forgotPassword,
        validatePasswordResetToken,
        resetPassword,
        changePassword,
        clearError,
    } = useAuth()

    return {
        passwordPolicy,

        isPasswordResetEnabled:
            serviceStatus.passwordResetEnabled,

        isRequestingReset:
            pendingOperation === 'forgotPassword',

        isResettingPassword:
            pendingOperation === 'resetPassword',

        isChangingPassword:
            pendingOperation === 'changePassword',

        error: operationError,

        forgotPassword,
        validatePasswordResetToken,
        resetPassword,
        changePassword,
        clearError,
    }
}

/* =========================================================
   AUTHENTICATION FEATURE AVAILABILITY
   ========================================================= */

export function useAuthFeatures() {
    const {
        authEnabled,
        authAvailable,
        isMock,
        serviceStatus,
        passwordPolicy,
    } = useAuth()

    return {
        authEnabled,
        authAvailable,
        isMock,

        registrationEnabled:
            serviceStatus.registrationEnabled,

        loginEnabled:
            serviceStatus.loginEnabled,

        emailVerificationEnabled:
            serviceStatus.emailVerificationEnabled,

        phoneVerificationEnabled:
            serviceStatus.phoneVerificationEnabled,

        passwordResetEnabled:
            serviceStatus.passwordResetEnabled,

        googleAuthenticationEnabled:
            serviceStatus.googleAuthenticationEnabled,

        multiFactorAuthenticationEnabled:
            serviceStatus.multiFactorAuthenticationEnabled,

        authenticationMethod:
            serviceStatus.authenticationMethod,

        csrfProtection:
            serviceStatus.csrfProtection,

        passwordPolicy,
    }
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

export default useAuth
