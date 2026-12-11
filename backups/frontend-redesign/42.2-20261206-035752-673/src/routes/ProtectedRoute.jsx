
import {
    useState,
} from 'react'

import {
    Link,
    Navigate,
    Outlet,
    useLocation,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    CircleAlert,
    LoaderCircle,
    LockKeyhole,
    Mail,
    RefreshCw,
    ShieldCheck,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../hooks/useAuth.js'

/* =========================================================
   SUE — PROTECTED ROUTE
   ========================================================= */

const DEFAULT_LOGIN_PATH = '/login'

const DEFAULT_ACCOUNT_PATH = '/account'

const DEFAULT_HOME_PATH = '/'

const DEFAULT_CONTENT = {
    loadingTitle: 'Checking your session',

    loadingDescription:
        'Please wait while we securely verify your account.',

    unavailableTitle:
        'Account access is unavailable',

    unavailableDescription:
        'Customer authentication is currently unavailable. Please try again later.',

    errorTitle:
        'Unable to verify your session',

    errorDescription:
        'We could not securely verify your account. Please check your connection and try again.',

    verificationTitle:
        'Verify your email address',

    verificationDescription:
        'Please verify your email address before accessing this part of your account.',

    accessDeniedTitle:
        'Access restricted',

    accessDeniedDescription:
        'Your account does not currently have access to this page.',
}

/* =========================================================
   SHARED STYLES
   ========================================================= */

const STYLES = {
    container: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        minHeight: '480px',
        padding: 'clamp(1.5rem, 5vw, 4rem)',
        background:
            'var(--color-background, #f6f2e9)',
    },

    card: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1.15rem',
        width: '100%',
        maxWidth: '460px',
        padding: 'clamp(1.5rem, 4vw, 2.75rem)',
        border:
            '1px solid var(--color-border, #dcdcd1)',
        borderRadius: '16px',
        background:
            'var(--color-background-light, #faf8f3)',
        textAlign: 'center',
        boxShadow:
            '0 12px 35px rgba(29, 53, 35, 0.05)',
    },

    icon: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '72px',
        height: '72px',
        borderRadius: '50%',
        background:
            'var(--color-background-sage, #e8e9db)',
        color:
            'var(--color-primary, #3b592d)',
    },

    heading: {
        margin: 0,
        color:
            'var(--color-text-heading, #1d3523)',
        fontFamily:
            'var(--font-heading, Georgia, serif)',
        fontSize:
            'clamp(1.4rem, 3vw, 1.85rem)',
        fontWeight: 400,
        lineHeight: 1.4,
    },

    description: {
        margin: 0,
        color:
            'var(--color-text-secondary, #465044)',
        fontSize: '0.9rem',
        lineHeight: 1.75,
        overflowWrap: 'anywhere',
    },

    actions: {
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        width: '100%',
        marginTop: '0.5rem',
    },

    primaryButton: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.65rem',
        width: '100%',
        minHeight: '48px',
        padding: '0.8rem 1.15rem',
        border:
            '1px solid var(--color-primary, #3b592d)',
        borderRadius: '8px',
        background:
            'var(--color-primary, #3b592d)',
        color: '#ffffff',
        fontFamily: 'inherit',
        fontSize: '0.875rem',
        fontWeight: 600,
        textDecoration: 'none',
        cursor: 'pointer',
    },

    secondaryButton: {
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.55rem',
        width: '100%',
        minHeight: '44px',
        padding: '0.7rem 1rem',
        border: 0,
        background: 'transparent',
        color:
            'var(--color-primary, #3b592d)',
        fontFamily: 'inherit',
        fontSize: '0.85rem',
        fontWeight: 600,
        textDecoration: 'none',
        cursor: 'pointer',
    },

    security: {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.45rem',
        marginTop: '0.5rem',
        color:
            'var(--color-text-muted, #72776d)',
        fontSize: '0.75rem',
    },
}

/* =========================================================
   SAFE INTERNAL NAVIGATION
   ========================================================= */

export function isSafeInternalPath(value) {
    if (
        typeof value !== 'string' ||
        !value.startsWith('/') ||
        value.startsWith('//') ||
        value.includes('\\') ||
        /[\u0000-\u001f\u007f]/.test(value)
    ) {
        return false
    }

    try {
        const base = 'https://sue.invalid'

        const parsed = new URL(value, base)

        const decodedPath =
            decodeURIComponent(parsed.pathname)

        return (
            parsed.origin === base &&
            decodedPath.startsWith('/') &&
            !decodedPath.startsWith('//') &&
            !decodedPath.includes('\\') &&
            !/[\u0000-\u001f\u007f]/.test(decodedPath)
        )
    } catch {
        return false
    }
}

function normalizeInternalPath(
    value,
    fallback = DEFAULT_HOME_PATH
) {
    return isSafeInternalPath(value)
        ? value
        : fallback
}

/* =========================================================
   AUTHENTICATION ROUTE DETECTION
   ========================================================= */

function isAuthenticationPath(value) {
    if (!isSafeInternalPath(value)) {
        return false
    }

    const pathname = new URL(
        value,
        'https://sue.invalid'
    ).pathname
        .replace(/\/+$/, '')
        .toLowerCase()

    return [
        '/login',
        '/register',
        '/forgot-password',
        '/reset-password',
    ].includes(pathname)
}

/* =========================================================
   SAFE RETURN DESTINATION
   ========================================================= */

export function getSafeReturnPath(
    value,
    fallback = DEFAULT_ACCOUNT_PATH
) {
    const safeFallback =
        isSafeInternalPath(fallback) &&
            !isAuthenticationPath(fallback)
            ? fallback
            : DEFAULT_ACCOUNT_PATH

    let destination = ''

    if (typeof value === 'string') {
        destination = value
    } else if (
        value &&
        typeof value === 'object'
    ) {
        const pathname =
            typeof value.pathname === 'string'
                ? value.pathname
                : ''

        const search =
            typeof value.search === 'string' &&
                value.search.startsWith('?')
                ? value.search
                : ''

        const hash =
            typeof value.hash === 'string' &&
                value.hash.startsWith('#')
                ? value.hash
                : ''

        destination =
            `${pathname}${search}${hash}`
    }

    if (
        !isSafeInternalPath(destination) ||
        isAuthenticationPath(destination)
    ) {
        return safeFallback
    }

    return destination
}

/* =========================================================
   LOGIN REDIRECTION STATE
   ========================================================= */

function createLoginState(location, reason) {
    const destination = getSafeReturnPath({
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
    })

    const parsed = new URL(
        destination,
        'https://sue.invalid'
    )

    /*
     * Preserve navigation information only.
     * Do not copy arbitrary location state.
     */

    return {
        from: {
            pathname: parsed.pathname,
            search: parsed.search,
            hash: parsed.hash,
        },

        returnTo: destination,

        reason,
    }
}

/* =========================================================
   SHARED ROUTE STATUS
   ========================================================= */

function RouteStatus({
    icon: Icon = ShieldCheck,
    title,
    description,
    children,
    loading = false,
    error = false,
    showSecurityNotice = true,
}) {
    return (
        <section
            style={STYLES.container}
            aria-busy={loading}
            aria-labelledby="sue-route-status-title"
        >
            <div style={STYLES.card}>
                <div
                    style={STYLES.icon}
                    aria-hidden="true"
                >
                    <Icon
                        size={32}
                        strokeWidth={1.5}
                    />
                </div>

                <h1
                    id="sue-route-status-title"
                    style={STYLES.heading}
                >
                    {title}
                </h1>

                <p
                    style={STYLES.description}
                    role={
                        error
                            ? 'alert'
                            : 'status'
                    }
                >
                    {description}
                </p>

                {children && (
                    <div style={STYLES.actions}>
                        {children}
                    </div>
                )}

                {showSecurityNotice && (
                    <div style={STYLES.security}>
                        <ShieldCheck
                            size={15}
                            aria-hidden="true"
                        />

                        Secure customer account
                    </div>
                )}
            </div>
        </section>
    )
}

/* =========================================================
   SESSION INITIALIZATION
   ========================================================= */

function RouteLoading({ content }) {
    return (
        <RouteStatus
            icon={LoaderCircle}
            title={content.loadingTitle}
            description={content.loadingDescription}
            loading
        />
    )
}

/* =========================================================
   AUTHENTICATION UNAVAILABLE
   ========================================================= */

function AuthenticationUnavailable({
    content,
    homePath,
}) {
    return (
        <RouteStatus
            icon={LockKeyhole}
            title={content.unavailableTitle}
            description={content.unavailableDescription}
        >
            <Link
                to={homePath}
                style={STYLES.primaryButton}
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                Return to Home
            </Link>

            <Link
                to="/contact"
                style={STYLES.secondaryButton}
            >
                Contact Support
            </Link>
        </RouteStatus>
    )
}

/* =========================================================
   SESSION VERIFICATION ERROR
   ========================================================= */

function SessionVerificationError({
    auth,
    content,
    homePath,
}) {
    const [isRetrying, setIsRetrying] =
        useState(false)

    const [retryError, setRetryError] =
        useState('')

    const canRetry =
        typeof auth?.restoreSession === 'function'

    async function handleRetry() {
        if (
            isRetrying ||
            !canRetry
        ) {
            return
        }

        setIsRetrying(true)

        setRetryError('')

        try {
            await auth.restoreSession({
                silent: false,
                force: true,
            })
        } catch {
            setRetryError(
                'Session verification failed. Please try again.'
            )
        } finally {
            setIsRetrying(false)
        }
    }

    return (
        <RouteStatus
            icon={CircleAlert}
            title={content.errorTitle}
            description={
                retryError ||
                content.errorDescription
            }
            loading={isRetrying}
            error
        >
            {canRetry && (
                <button
                    type="button"
                    disabled={isRetrying}
                    style={{
                        ...STYLES.primaryButton,

                        opacity:
                            isRetrying
                                ? 0.65
                                : 1,

                        cursor:
                            isRetrying
                                ? 'not-allowed'
                                : 'pointer',
                    }}
                    onClick={handleRetry}
                >
                    {isRetrying ? (
                        <>
                            <LoaderCircle
                                size={18}
                                aria-hidden="true"
                            />

                            Checking Session...
                        </>
                    ) : (
                        <>
                            <RefreshCw
                                size={18}
                                aria-hidden="true"
                            />

                            Try Again
                        </>
                    )}
                </button>
            )}

            <Link
                to={homePath}
                style={STYLES.secondaryButton}
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                Return to Home
            </Link>
        </RouteStatus>
    )
}

/* =========================================================
   EMAIL VERIFICATION REQUIRED
   ========================================================= */

function EmailVerificationRequired({
    content,
    verificationPath,
    accountPath,
    location,
}) {
    return (
        <RouteStatus
            icon={Mail}
            title={content.verificationTitle}
            description={content.verificationDescription}
        >
            {verificationPath && (
                <Link
                    to={verificationPath}
                    state={createLoginState(
                        location,
                        'email_verification_required'
                    )}
                    style={STYLES.primaryButton}
                >
                    Verify Email Address

                    <ArrowRight
                        size={17}
                        aria-hidden="true"
                    />
                </Link>
            )}

            {location.pathname !== accountPath && (
                <Link
                    to={accountPath}
                    style={STYLES.secondaryButton}
                >
                    Return to My Account
                </Link>
            )}

            <Link
                to="/contact"
                style={STYLES.secondaryButton}
            >
                Contact Support
            </Link>
        </RouteStatus>
    )
}

/* =========================================================
   ACCESS DENIED
   ========================================================= */

function AccessDenied({
    content,
    accountPath,
    homePath,
    location,
}) {
    return (
        <RouteStatus
            icon={LockKeyhole}
            title={content.accessDeniedTitle}
            description={content.accessDeniedDescription}
        >
            <Link
                to={
                    location.pathname === accountPath
                        ? homePath
                        : accountPath
                }
                style={STYLES.primaryButton}
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                {location.pathname === accountPath
                    ? 'Return to Home'
                    : 'Return to My Account'
                }
            </Link>

            <Link
                to="/contact"
                style={STYLES.secondaryButton}
            >
                Contact Support
            </Link>
        </RouteStatus>
    )
}

/* =========================================================
   CUSTOMER ACCOUNT ELIGIBILITY
   ========================================================= */

function isCustomerAccountAvailable(customer) {
    if (
        !customer ||
        typeof customer !== 'object'
    ) {
        return false
    }

    const status = String(
        customer.status ?? ''
    ).trim().toLowerCase()

    const blockedStatuses = [
        'suspended',
        'disabled',
        'deactivated',
        'deleted',
        'locked',
        'blocked',
        'banned',
        'inactive',
    ]

    if (blockedStatuses.includes(status)) {
        return false
    }

    return true
}

/* =========================================================
   EMAIL VERIFICATION STATUS
   ========================================================= */

function isCustomerEmailVerified(auth) {
    if (
        typeof auth?.isEmailVerified === 'boolean'
    ) {
        return auth.isEmailVerified
    }

    return (
        auth?.customer?.emailVerified === true
    )
}

/* =========================================================
   PROTECTED ROUTE
   ========================================================= */

export function ProtectedRoute({
    children,

    requireEmailVerification = false,

    authorize,

    loginPath = DEFAULT_LOGIN_PATH,

    accountPath = DEFAULT_ACCOUNT_PATH,

    homePath = DEFAULT_HOME_PATH,

    verificationPath = null,

    content: providedContent,

    loadingFallback,

    unavailableFallback,

    errorFallback,

    verificationFallback,

    accessDeniedFallback,
}) {
    const auth = useOptionalAuth()

    const location = useLocation()

    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,
    }

    const safeLoginPath =
        normalizeInternalPath(
            loginPath,
            DEFAULT_LOGIN_PATH
        )

    const safeAccountPath =
        getSafeReturnPath(
            accountPath,
            DEFAULT_ACCOUNT_PATH
        )

    const safeHomePath =
        getSafeReturnPath(
            homePath,
            DEFAULT_HOME_PATH
        )

    const safeVerificationPath =
        isSafeInternalPath(verificationPath)
            ? verificationPath
            : null

    /*
     * 1. Authentication provider is missing.
     *
     * Never render private content when the
     * authentication context is unavailable.
     */

    if (!auth) {
        return (
            unavailableFallback ?? (
                <AuthenticationUnavailable
                    content={content}
                    homePath={safeHomePath}
                />
            )
        )
    }

    /*
     * 2. Authentication is disabled or the
     * application is using mock data.
     */

    if (
        auth.authAvailable !== true ||
        auth.isMock === true
    ) {
        return (
            unavailableFallback ?? (
                <AuthenticationUnavailable
                    content={content}
                    homePath={safeHomePath}
                />
            )
        )
    }

    /*
     * 3. Wait until the initial server session
     * verification has completed.
     */

    if (
        auth.isInitializing === true ||
        auth.status === 'initializing' ||
        auth.isInitialized !== true
    ) {
        return (
            loadingFallback ?? (
                <RouteLoading
                    content={content}
                />
            )
        )
    }

    /*
     * 4. Distinguish a failed session check
     * from an ordinary guest session.
     */

    if (auth.status === 'error') {
        return (
            errorFallback ?? (
                <SessionVerificationError
                    auth={auth}
                    content={content}
                    homePath={safeHomePath}
                />
            )
        )
    }

    /*
     * 5. Redirect unauthenticated customers
     * while preserving their intended destination.
     */

    if (
        auth.isAuthenticated !== true ||
        auth.status !== 'authenticated'
    ) {
        if (location.pathname === safeLoginPath) {
            return (
                <AuthenticationUnavailable
                    content={content}
                    homePath={safeHomePath}
                />
            )
        }

        return (
            <Navigate
                to={safeLoginPath}
                replace
                state={createLoginState(
                    location,
                    'authentication_required'
                )}
            />
        )
    }

    /*
     * 6. Reject unavailable customer accounts.
     */

    const customer =
        auth.customer ?? auth.user

    if (
        !isCustomerAccountAvailable(customer)
    ) {
        return (
            accessDeniedFallback ?? (
                <AccessDenied
                    content={content}
                    accountPath={safeAccountPath}
                    homePath={safeHomePath}
                    location={location}
                />
            )
        )
    }

    /*
     * 7. Optionally require a verified
     * email address.
     */

    if (
        requireEmailVerification &&
        !isCustomerEmailVerified(auth)
    ) {
        return (
            verificationFallback ?? (
                <EmailVerificationRequired
                    content={content}
                    verificationPath={
                        safeVerificationPath
                    }
                    accountPath={safeAccountPath}
                    location={location}
                />
            )
        )
    }

    /*
     * 8. Optional application-specific
     * authorization.
     *
     * The callback must return true explicitly.
     * Asynchronous callbacks are not supported.
     */

    if (authorize !== undefined) {
        let allowed = false

        if (typeof authorize === 'function') {
            try {
                allowed =
                    authorize(customer, auth) === true
            } catch {
                allowed = false
            }
        }

        if (!allowed) {
            return (
                accessDeniedFallback ?? (
                    <AccessDenied
                        content={content}
                        accountPath={safeAccountPath}
                        homePath={safeHomePath}
                        location={location}
                    />
                )
            )
        }
    }

    /*
     * 9. Authentication and authorization
     * checks have passed.
     *
     * Support both component wrappers and
     * nested React Router routes.
     */

    return children ?? <Outlet />
}

/* =========================================================
   GUEST-ONLY ROUTE
   ========================================================= */

export function GuestRoute({
    children,

    redirectTo = DEFAULT_ACCOUNT_PATH,

    loadingFallback,

    content: providedContent,
}) {
    const auth = useOptionalAuth()

    const location = useLocation()

    const content = {
        ...DEFAULT_CONTENT,
        ...providedContent,
    }

    /*
     * Public authentication pages remain
     * accessible in development preview mode.
     *
     * Their forms independently enforce
     * authentication availability.
     */

    if (
        !auth ||
        auth.authAvailable !== true ||
        auth.isMock === true
    ) {
        return children ?? <Outlet />
    }

    if (
        auth.isInitializing === true ||
        auth.status === 'initializing' ||
        auth.isInitialized !== true
    ) {
        return (
            loadingFallback ?? (
                <RouteLoading
                    content={content}
                />
            )
        )
    }

    if (
        auth.isAuthenticated === true &&
        auth.status === 'authenticated' &&
        isCustomerAccountAvailable(
            auth.customer ?? auth.user
        )
    ) {
        const destination =
            getSafeReturnPath(
                location.state?.returnTo ??
                location.state?.from,
                redirectTo
            )

        return (
            <Navigate
                to={destination}
                replace
            />
        )
    }

    return children ?? <Outlet />
}

export default ProtectedRoute
