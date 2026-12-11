import {
    useRef,
    useState,
} from 'react'

import {
    ShieldCheck,
    LoaderCircle,
    WifiOff,
    RefreshCw,
    LogOut,
} from 'lucide-react'

import { useAdminAuth } from './useAdminAuth.js'

import './AuthStatusPage.css'

export function AuthStatusPage({
    mode = 'loading',
}) {
    const {
        restoreSession,
        logout,
        busy,
    } = useAdminAuth()

    const [actionError, setActionError] = useState('')
    const [retrying, setRetrying] = useState(false)

    const actionRef = useRef(false)

    const unavailable = mode === 'unavailable'

    async function handleRetry() {
        if (actionRef.current || busy) {
            return
        }

        actionRef.current = true

        setRetrying(true)
        setActionError('')

        try {
            await restoreSession()
        } catch {
            setActionError(
                'Unable to verify your session.',
            )
        } finally {
            actionRef.current = false
            setRetrying(false)
        }
    }

    async function handleLogout() {
        if (actionRef.current || busy) {
            return
        }

        actionRef.current = true
        setActionError('')

        try {
            await logout()
        } catch {
            setActionError(
                'Unable to complete sign-out. Please try again.',
            )
        } finally {
            actionRef.current = false
        }
    }

    return (
        <main className="auth-status-page">
            <section
                className="auth-status-card"
                aria-labelledby="auth-status-heading"
                aria-busy={!unavailable || retrying || busy}
            >
                <div className="auth-status-brand">
                    <ShieldCheck
                        size={25}
                        aria-hidden="true"
                    />

                    <span>SUE Administration</span>
                </div>

                <div className="auth-status-icon">
                    {unavailable ? (
                        <WifiOff
                            size={30}
                            aria-hidden="true"
                        />
                    ) : (
                        <LoaderCircle
                            size={30}
                            className="auth-status-spinner"
                            aria-hidden="true"
                        />
                    )}
                </div>

                <h1 id="auth-status-heading">
                    {unavailable
                        ? 'Unable to verify your session'
                        : 'Verifying your session'}
                </h1>

                <p role="status">
                    {unavailable
                        ? 'The administration service could not verify your session. Your account has not been granted access.'
                        : 'Please wait while we securely verify your administrator access.'}
                </p>

                {actionError && (
                    <p
                        className="auth-status-error"
                        role="alert"
                    >
                        {actionError}
                    </p>
                )}

                {unavailable && (
                    <div className="auth-status-actions">
                        <button
                            type="button"
                            className="auth-status-primary"
                            onClick={handleRetry}
                            disabled={retrying || busy}
                        >
                            <RefreshCw
                                size={17}
                                aria-hidden="true"
                            />

                            Try again
                        </button>

                        <button
                            type="button"
                            className="auth-status-secondary"
                            onClick={handleLogout}
                            disabled={retrying || busy}
                        >
                            <LogOut
                                size={17}
                                aria-hidden="true"
                            />

                            Sign out
                        </button>
                    </div>
                )}
            </section>
        </main>
    )
}

export default AuthStatusPage
