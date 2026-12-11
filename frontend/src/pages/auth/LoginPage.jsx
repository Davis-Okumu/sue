
import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Link,
    Navigate,
    useLocation,
    useNavigate,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CheckCircle2,
    CircleAlert,
    Eye,
    EyeOff,
    Leaf,
    LoaderCircle,
    LockKeyhole,
    Mail,
    ShieldCheck,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../../hooks/useAuth.js'

import {
    getAuthErrorMessage,
    getAuthServiceStatus,
} from '../../services/auth.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './LoginPage.css'
import '../account/EditorialCustomer.css'

/* =========================================================
   SUE — CUSTOMER LOGIN PAGE
   ========================================================= */

const DEFAULT_CONTENT = {
    eyebrow: 'Welcome Back',

    heading: 'Sign in to your account',

    description:
        'Continue your journey of reading, reflection and personal growth.',

    emailLabel: 'Email address',

    emailPlaceholder: 'Enter your email address',

    passwordLabel: 'Password',

    passwordPlaceholder: 'Enter your password',

    rememberMeLabel: 'Remember me',

    submitLabel: 'Sign In',

    registerHeading: 'New to SUE?',

    registerLabel: 'Create an account',

    showRememberMe: true,

    showForgotPassword: true,

    showRegistration: true,

    showSecurityNotice: true,

    showBrandPanel: true,

    brandPanel: {
        eyebrow: 'Books • Wellness • Growth',

        heading:
            'A space to read, reflect and grow.',

        description:
            'Discover meaningful books, thoughtful wellness resources and opportunities for personal growth.',

        image: '/images/hero/hero-main.webp',

        imageAlt:
            'A peaceful reading space with books and natural light',

        benefits: [
            'Discover your next favourite book',
            'Explore wellness programs',
            'Manage your orders and registrations',
        ],
    },

    seo: {
        title: 'Sign In | SUE',

        description:
            'Sign in to your SUE customer account.',
    },
}

const INITIAL_FORM = {
    email: '',
    password: '',
    rememberMe: false,
}

const SERVICE_STATUS = getAuthServiceStatus()

/* =========================================================
   CONTENT NORMALIZATION
   ========================================================= */

function normalizeContent(content) {
    const source =
        content && typeof content === 'object'
            ? content
            : {}

    return {
        ...DEFAULT_CONTENT,
        ...source,

        brandPanel: {
            ...DEFAULT_CONTENT.brandPanel,
            ...source.brandPanel,
        },

        seo: {
            ...DEFAULT_CONTENT.seo,
            ...source.seo,
        },
    }
}

/* =========================================================
   SAFE REDIRECT DESTINATION
   ========================================================= */

function resolveRedirect(location) {
    const from = location.state?.from

    const candidate =
        typeof from === 'string'
            ? from
            : from?.pathname
                ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`
                : '/account'

    if (
        !candidate.startsWith('/') ||
        candidate.startsWith('//') ||
        candidate.includes('\\') ||
        /[\u0000-\u001f\u007f]/.test(candidate)
    ) {
        return '/account'
    }

    try {
        const url = new URL(
            candidate,
            window.location.origin
        )

        if (
            url.origin !== window.location.origin
        ) {
            return '/account'
        }

        const blockedRoutes = [
            '/login',
            '/register',
            '/forgot-password',
            '/reset-password',
        ]

        const pathname =
            url.pathname
                .replace(/\/+$/, '')
                .toLowerCase()

        if (blockedRoutes.includes(pathname)) {
            return '/account'
        }

        return (
            url.pathname +
            url.search +
            url.hash
        )
    } catch {
        return '/account'
    }
}

/* =========================================================
   FORM VALIDATION
   ========================================================= */

function validateLoginForm(form) {
    const errors = {}

    const email = form.email.trim()

    if (!email) {
        errors.email =
            'Enter your email address.'
    } else if (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        errors.email =
            'Enter a valid email address.'
    }

    if (!form.password) {
        errors.password =
            'Enter your password.'
    } else if (form.password.length > 128) {
        errors.password =
            'The password is too long.'
    }

    return errors
}

function normalizeFieldErrors(error) {
    const fields =
        error?.details?.fields ?? {}

    const result = {}

    for (const field of [
        'email',
        'password',
        'code',
    ]) {
        const value = fields[field]

        if (typeof value === 'string') {
            result[field] = value
        } else if (
            Array.isArray(value) &&
            typeof value[0] === 'string'
        ) {
            result[field] = value[0]
        }
    }

    return result
}

/* =========================================================
   SAFE IMAGE SOURCE
   ========================================================= */

function resolveImage(value) {
    const source =
        typeof value === 'string'
            ? value.trim()
            : value?.url ?? value?.src ?? ''

    if (
        typeof source !== 'string' ||
        !source ||
        source.includes('\\')
    ) {
        return ''
    }

    if (
        source.startsWith('/') &&
        !source.startsWith('//')
    ) {
        return source
    }

    try {
        const url = new URL(source)

        return url.protocol === 'https:'
            ? url.href
            : ''
    } catch {
        return ''
    }
}

/* =========================================================
   PAGE SEO
   ========================================================= */

function useLoginSeo(seo) {
    const title = seo.title
    const description = seo.description

    useEffect(() => {
        const previousTitle = document.title

        document.title =
            title || 'Sign In | SUE'

        const definitions = [
            {
                name: 'description',
                content: description || '',
            },
            {
                name: 'robots',
                content: 'noindex, follow',
            },
        ]

        const records = definitions.map(
            ({ name, content }) => {
                let element =
                    document.querySelector(
                        `meta[name="${name}"]`
                    )

                const created = !element

                if (!element) {
                    element =
                        document.createElement('meta')

                    element.setAttribute(
                        'name',
                        name
                    )

                    document.head.appendChild(
                        element
                    )
                }

                const previous =
                    element.getAttribute('content')

                element.setAttribute(
                    'content',
                    content
                )

                return {
                    element,
                    created,
                    previous,
                }
            }
        )

        return () => {
            document.title = previousTitle

            records.forEach((record) => {
                if (record.created) {
                    record.element.remove()
                } else if (
                    record.previous === null
                ) {
                    record.element.removeAttribute(
                        'content'
                    )
                } else {
                    record.element.setAttribute(
                        'content',
                        record.previous
                    )
                }
            })
        }
    }, [title, description])
}

/* =========================================================
   FEEDBACK MESSAGE
   ========================================================= */

function FeedbackMessage({
    message,
    type = 'error',
}) {
    if (!message) {
        return null
    }

    const Icon =
        type === 'success'
            ? CheckCircle2
            : CircleAlert

    return (
        <div
            className={
                `sue-login-feedback ` +
                `sue-login-feedback--${type}`
            }
            role={
                type === 'error'
                    ? 'alert'
                    : 'status'
            }
        >
            <Icon
                size={19}
                aria-hidden="true"
            />

            <p>{message}</p>
        </div>
    )
}

/* =========================================================
   BRAND PANEL
   ========================================================= */

function LoginBrandPanel({ content }) {
    const image = resolveImage(
        content.image
    )

    const [failedImage, setFailedImage] =
        useState('')

    const showImage =
        image && failedImage !== image

    const benefits =
        Array.isArray(content.benefits)
            ? content.benefits.filter(
                (item) =>
                    typeof item === 'string' &&
                    item.trim()
            )
            : []

    return (
        <aside className="sue-login-brand sue-v2-auth-brand">
            <div className="sue-v2-auth-photo">
            {showImage && (
                <img
                    className="sue-login-brand-image"
                    src={image}
                    alt={content.imageAlt ?? ''}
                    onError={() =>
                        setFailedImage(image)
                    }
                />
            )}

            </div>

            <div className="sue-login-brand-content sue-v2-auth-brand-copy">
                <div className="sue-login-brand-icon">
                    <BookOpen
                        size={32}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />

                    <Leaf
                        size={19}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />
                </div>

                {content.eyebrow && (
                    <span className="sue-login-brand-eyebrow">
                        {content.eyebrow}
                    </span>
                )}

                <h2>{content.heading}</h2>

                {content.description && (
                    <p>{content.description}</p>
                )}

                {benefits.length > 0 && (
                    <ul className="sue-login-brand-benefits">
                        {benefits.map(
                            (benefit, index) => (
                                <li
                                    key={`${index}-${benefit}`}
                                >
                                    <CheckCircle2
                                        size={19}
                                        aria-hidden="true"
                                    />

                                    <span>
                                        {benefit}
                                    </span>
                                </li>
                            )
                        )}
                    </ul>
                )}
            </div>
        </aside>
    )
}

/* =========================================================
   SESSION LOADING STATE
   ========================================================= */

function LoginLoading() {
    return (
        <div
            className="sue-login-loading"
            role="status"
        >
            <LoaderCircle
                size={32}
                className="sue-login-spinner"
                aria-hidden="true"
            />

            <p>Checking your session...</p>
        </div>
    )
}

/* =========================================================
   LOGIN FORM
   ========================================================= */

function LoginForm({
    auth,
    content,
    redirectTo,
    onVerificationRequired,
}) {
    const navigate = useNavigate()

    const [form, setForm] =
        useState(INITIAL_FORM)

    const [errors, setErrors] =
        useState({})

    const [message, setMessage] =
        useState('')

    const [showPassword, setShowPassword] =
        useState(false)

    const [isSubmitting, setIsSubmitting] =
        useState(false)

    const submittingRef = useRef(false)

    const emailRef = useRef(null)

    const passwordRef = useRef(null)

    const mountedRef = useRef(false)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    const available =
        auth?.authAvailable === true &&
        auth?.serviceStatus?.loginEnabled === true

    const busy =
        isSubmitting ||
        auth?.isSubmitting === true

    const disabled =
        !available || busy

    function updateField(field, value) {
        setForm((current) => ({
            ...current,
            [field]: value,
        }))

        setErrors((current) => ({
            ...current,
            [field]: undefined,
        }))

        setMessage('')
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            disabled ||
            submittingRef.current
        ) {
            return
        }

        const validationErrors =
            validateLoginForm(form)

        setErrors(validationErrors)

        setMessage('')

        if (
            Object.keys(validationErrors).length
        ) {
            if (validationErrors.email) {
                emailRef.current?.focus()
            } else {
                passwordRef.current?.focus()
            }

            return
        }

        submittingRef.current = true

        setIsSubmitting(true)

        try {
            auth.clearError()

            const result = await auth.login({
                email:
                    form.email.trim().toLowerCase(),

                password: form.password,

                rememberMe:
                    content.showRememberMe &&
                    form.rememberMe,
            })

            if (!mountedRef.current) {
                return
            }

            setForm((current) => ({
                ...current,
                password: '',
            }))

            if (
                result.requiresEmailVerification
            ) {
                onVerificationRequired(
                    result.verificationEmail ||
                    form.email.trim()
                )

                return
            }

            if (result.authenticated) {
                navigate(
                    redirectTo,
                    { replace: true }
                )

                return
            }

            setMessage(
                'Unable to establish your session. Please try again.'
            )
        } catch (error) {
            if (
                !mountedRef.current ||
                isRequestCancelled(error)
            ) {
                return
            }

            setErrors(
                normalizeFieldErrors(error)
            )

            if (
                error?.code ===
                'INVALID_CREDENTIALS'
            ) {
                setMessage(
                    'The email address or password is incorrect.'
                )
            } else {
                setMessage(
                    getAuthErrorMessage(
                        error,
                        'Unable to sign in. Please try again.'
                    )
                )
            }
        } finally {
            submittingRef.current = false

            if (mountedRef.current) {
                setIsSubmitting(false)
            }
        }
    }

    return (
        <>
            <div className="sue-login-heading">
                <span className="sue-login-eyebrow">
                    {content.eyebrow}
                </span>

                <h1>{content.heading}</h1>

                <p>{content.description}</p>
            </div>

            {!available && (
                <FeedbackMessage
                    type="info"
                    message={
                        auth?.isMock ||
                            SERVICE_STATUS.isMock
                            ? 'Customer authentication is not available in development preview mode.'
                            : 'Customer sign-in is currently unavailable.'
                    }
                />
            )}

            <FeedbackMessage
                message={message}
            />

            <form
                className="sue-login-form"
                onSubmit={handleSubmit}
                noValidate
                aria-busy={busy}
            >
                <div className="sue-login-field">
                    <label htmlFor="sue-login-email">
                        {content.emailLabel}
                    </label>

                    <div
                        className={
                            'sue-login-input-wrapper' +
                            (
                                errors.email
                                    ? ' has-error'
                                    : ''
                            )
                        }
                    >
                        <Mail
                            size={19}
                            aria-hidden="true"
                        />

                        <input
                            ref={emailRef}
                            id="sue-login-email"
                            name="email"
                            type="email"
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck={false}
                            maxLength={254}
                            value={form.email}
                            placeholder={
                                content.emailPlaceholder
                            }
                            onChange={(event) =>
                                updateField(
                                    'email',
                                    event.target.value
                                )
                            }
                            disabled={disabled}
                            required
                            aria-invalid={
                                Boolean(errors.email)
                            }
                            aria-describedby={
                                errors.email
                                    ? 'sue-login-email-error'
                                    : undefined
                            }
                        />
                    </div>

                    {errors.email && (
                        <span
                            id="sue-login-email-error"
                            className="sue-login-field-error"
                        >
                            {errors.email}
                        </span>
                    )}
                </div>

                <div className="sue-login-field">
                    <label htmlFor="sue-login-password">
                        {content.passwordLabel}
                    </label>

                    <div
                        className={
                            'sue-login-input-wrapper' +
                            (
                                errors.password
                                    ? ' has-error'
                                    : ''
                            )
                        }
                    >
                        <LockKeyhole
                            size={19}
                            aria-hidden="true"
                        />

                        <input
                            ref={passwordRef}
                            id="sue-login-password"
                            name="password"
                            type={
                                showPassword
                                    ? 'text'
                                    : 'password'
                            }
                            autoComplete="current-password"
                            maxLength={128}
                            value={form.password}
                            placeholder={
                                content.passwordPlaceholder
                            }
                            onChange={(event) =>
                                updateField(
                                    'password',
                                    event.target.value
                                )
                            }
                            disabled={disabled}
                            required
                            aria-invalid={
                                Boolean(errors.password)
                            }
                            aria-describedby={
                                errors.password
                                    ? 'sue-login-password-error'
                                    : undefined
                            }
                        />

                        <button
                            type="button"
                            className="sue-login-password-toggle"
                            aria-label={
                                showPassword
                                    ? 'Hide password'
                                    : 'Show password'
                            }
                            disabled={disabled}
                            onClick={() =>
                                setShowPassword(
                                    (current) => !current
                                )
                            }
                        >
                            {showPassword
                                ? <EyeOff size={19} />
                                : <Eye size={19} />
                            }
                        </button>
                    </div>

                    {errors.password && (
                        <span
                            id="sue-login-password-error"
                            className="sue-login-field-error"
                        >
                            {errors.password}
                        </span>
                    )}
                </div>

                <div className="sue-login-options">
                    {content.showRememberMe && (
                        <label className="sue-login-checkbox">
                            <input
                                type="checkbox"
                                checked={form.rememberMe}
                                disabled={disabled}
                                onChange={(event) =>
                                    updateField(
                                        'rememberMe',
                                        event.target.checked
                                    )
                                }
                            />

                            <span>
                                {content.rememberMeLabel}
                            </span>
                        </label>
                    )}

                    {content.showForgotPassword && (
                        <Link
                            className="sue-login-text-link"
                            to="/forgot-password"
                        >
                            Forgot password?
                        </Link>
                    )}
                </div>

                <button
                    className="sue-login-submit"
                    type="submit"
                    disabled={disabled}
                >
                    {isSubmitting ? (
                        <>
                            <LoaderCircle
                                size={20}
                                className="sue-login-spinner"
                                aria-hidden="true"
                            />

                            <span>Signing in...</span>
                        </>
                    ) : (
                        <>
                            <span>
                                {content.submitLabel}
                            </span>

                            <ArrowRight
                                size={19}
                                aria-hidden="true"
                            />
                        </>
                    )}
                </button>
            </form>

            {content.showRegistration && (
                <div className="sue-login-registration">
                    <div className="sue-login-divider">
                        <span />

                        <p>
                            {content.registerHeading}
                        </p>

                        <span />
                    </div>

                    <Link
                        className="sue-login-register-button"
                        to="/register"
                        state={{
                            from: redirectTo,
                        }}
                    >
                        {content.registerLabel}

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </Link>
                </div>
            )}
        </>
    )
}

/* =========================================================
   EMAIL VERIFICATION FORM
   ========================================================= */

function EmailVerificationForm({
    auth,
    email,
    redirectTo,
    onBack,
}) {
    const navigate = useNavigate()

    const [code, setCode] = useState('')

    const [error, setError] = useState('')

    const [success, setSuccess] = useState('')

    const [verified, setVerified] =
        useState(false)

    const [pending, setPending] =
        useState(null)

    const [resendAvailableAt, setResendAvailableAt] =
        useState(0)

    const [remainingSeconds, setRemainingSeconds] =
        useState(0)

    const operationRef = useRef(false)

    const mountedRef = useRef(false)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    useEffect(() => {
        if (!resendAvailableAt) {
            return undefined
        }

        const updateCountdown = () => {
            setRemainingSeconds(
                Math.max(
                    0,
                    Math.ceil(
                        (
                            resendAvailableAt -
                            Date.now()
                        ) / 1000
                    )
                )
            )
        }

        const interval = window.setInterval(
            updateCountdown,
            1000
        )

        return () => {
            window.clearInterval(interval)
        }
    }, [resendAvailableAt])

    const enabled =
        auth?.serviceStatus
            ?.emailVerificationEnabled === true

    const busy =
        pending !== null ||
        auth?.isSubmitting === true

    async function handleVerify(event) {
        event.preventDefault()

        if (
            !enabled ||
            busy ||
            operationRef.current
        ) {
            return
        }

        setError('')
        setSuccess('')

        if (!/^\d{6}$/.test(code)) {
            setError(
                'Enter the six-digit verification code.'
            )

            return
        }

        operationRef.current = true

        setPending('verify')

        try {
            const result =
                await auth.verifyEmail({
                    email,
                    code,
                })

            if (!mountedRef.current) {
                return
            }

            setCode('')

            if (result.authenticated) {
                navigate(
                    redirectTo,
                    { replace: true }
                )

                return
            }

            if (
                result.requiresEmailVerification
            ) {
                setError(
                    'Email verification is still required.'
                )

                return
            }

            setVerified(true)

            setSuccess(
                'Verification completed. You can now sign in.'
            )
        } catch (requestError) {
            if (
                mountedRef.current &&
                !isRequestCancelled(requestError)
            ) {
                setError(
                    getAuthErrorMessage(
                        requestError,
                        'Unable to verify your email.'
                    )
                )
            }
        } finally {
            operationRef.current = false

            if (mountedRef.current) {
                setPending(null)
            }
        }
    }

    async function handleResend() {
        if (
            !enabled ||
            busy ||
            verified ||
            operationRef.current ||
            Date.now() < resendAvailableAt
        ) {
            return
        }

        operationRef.current = true

        setPending('resend')

        setError('')
        setSuccess('')

        try {
            const result =
                await auth.resendVerificationCode(
                    email
                )

            if (!mountedRef.current) {
                return
            }

            const cooldown = Math.max(
                60,
                Math.ceil(
                    result.retryAfterSeconds ?? 0
                )
            )

            setRemainingSeconds(cooldown)

            setResendAvailableAt(
                Date.now() + cooldown * 1000
            )

            setSuccess(result.message)
        } catch (requestError) {
            if (
                mountedRef.current &&
                !isRequestCancelled(requestError)
            ) {
                setError(
                    getAuthErrorMessage(
                        requestError,
                        'Unable to request another code.'
                    )
                )
            }
        } finally {
            operationRef.current = false

            if (mountedRef.current) {
                setPending(null)
            }
        }
    }

    return (
        <>
            <div className="sue-login-verification-icon">
                <Mail
                    size={32}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-login-heading">
                <span className="sue-login-eyebrow">
                    Account Verification
                </span>

                <h1>Verify your email</h1>

                <p>
                    Enter the verification code sent to
                    your email address.
                </p>

                <strong className="sue-login-verification-email">
                    {email}
                </strong>
            </div>

            <FeedbackMessage
                message={error}
            />

            <FeedbackMessage
                type="success"
                message={success}
            />

            {!enabled && (
                <FeedbackMessage
                    type="info"
                    message="Email verification is currently unavailable."
                />
            )}

            {!verified && (
                <>
                    <form
                        className="sue-login-form"
                        onSubmit={handleVerify}
                        noValidate
                    >
                        <div className="sue-login-field">
                            <label htmlFor="sue-login-code">
                                Verification code
                            </label>

                            <input
                                id="sue-login-code"
                                className="sue-login-code-input"
                                type="text"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                placeholder="000000"
                                value={code}
                                disabled={
                                    busy || !enabled
                                }
                                onChange={(event) => {
                                    setCode(
                                        event.target.value
                                            .replace(/\D/g, '')
                                            .slice(0, 6)
                                    )

                                    setError('')
                                }}
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            className="sue-login-submit"
                            disabled={
                                busy ||
                                !enabled ||
                                code.length !== 6
                            }
                        >
                            {pending === 'verify' ? (
                                <>
                                    <LoaderCircle
                                        size={19}
                                        className="sue-login-spinner"
                                        aria-hidden="true"
                                    />

                                    Verifying...
                                </>
                            ) : (
                                <>
                                    Verify Email

                                    <ArrowRight
                                        size={19}
                                        aria-hidden="true"
                                    />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="sue-login-resend">
                        <span>
                            Didn't receive a code?
                        </span>

                        <button
                            type="button"
                            className="sue-login-text-link"
                            onClick={handleResend}
                            disabled={
                                busy ||
                                !enabled ||
                                remainingSeconds > 0
                            }
                        >
                            {pending === 'resend'
                                ? 'Sending...'
                                : remainingSeconds > 0
                                    ? `Resend in ${remainingSeconds}s`
                                    : 'Resend code'
                            }
                        </button>
                    </div>
                </>
            )}

            <button
                type="button"
                className="sue-login-back-button"
                onClick={onBack}
                disabled={busy}
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                Back to sign in
            </button>
        </>
    )
}

/* =========================================================
   SECURITY NOTICE
   ========================================================= */

function LoginSecurityNotice() {
    return (
        <div className="sue-login-security">
            <ShieldCheck
                size={19}
                aria-hidden="true"
            />

            <p>
                Your account credentials are used
                to establish your customer session.
                Read our{' '}
                <Link to="/privacy-policy">
                    Privacy Policy
                </Link>
                {' '}for more information.
            </p>
        </div>
    )
}

/* =========================================================
   LOGIN PAGE
   ========================================================= */

export default function LoginPage({
    content: providedContent,
}) {
    const auth = useOptionalAuth()

    const location = useLocation()

    const content = normalizeContent(
        providedContent
    )

    const redirectTo = resolveRedirect(
        location
    )

    const [
        verificationEmail,
        setVerificationEmail,
    ] = useState('')

    const [
        verificationDismissed,
        setVerificationDismissed,
    ] = useState(false)

    useLoginSeo(content.seo)

    const activeVerificationEmail =
        verificationEmail ||
        (
            !verificationDismissed &&
                auth?.requiresEmailVerification
                ? auth.verificationEmail
                : ''
        )

    function handleVerificationRequired(email) {
        setVerificationDismissed(false)

        setVerificationEmail(email)
    }

    function handleBackToLogin() {
        auth?.clearVerification()

        auth?.clearError()

        setVerificationEmail('')

        setVerificationDismissed(true)
    }

    if (auth?.isAuthenticated) {
        return (
            <Navigate
                to={redirectTo}
                replace
            />
        )
    }

    return (
        <section className="sue-login-page sue-v2-auth sue-v2-auth-login">
            <div className="sue-login-container">
                <Link
                    to="/"
                    className="sue-login-home-link"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to home
                </Link>

                <div
                    className={
                        'sue-login-layout sue-v2-auth-layout' +
                        (
                            !content.showBrandPanel
                                ? ' sue-login-layout--single sue-v2-auth-single'
                                : ''
                        )
                    }
                >
                    <div className="sue-login-main sue-v2-auth-main">
                        <div className="sue-login-card sue-v2-auth-card">
                            {auth?.isInitializing ? (
                                <LoginLoading />
                            ) : activeVerificationEmail ? (
                                <EmailVerificationForm
                                    key={activeVerificationEmail}
                                    auth={auth}
                                    email={activeVerificationEmail}
                                    redirectTo={redirectTo}
                                    onBack={handleBackToLogin}
                                />
                            ) : (
                                <>
                                    {auth?.sessionError && (
                                        <FeedbackMessage
                                            type="info"
                                            message={
                                                auth.sessionError.message
                                            }
                                        />
                                    )}

                                    <LoginForm
                                        auth={auth}
                                        content={content}
                                        redirectTo={redirectTo}
                                        onVerificationRequired={
                                            handleVerificationRequired
                                        }
                                    />
                                </>
                            )}

                            {content.showSecurityNotice && (
                                <LoginSecurityNotice />
                            )}
                        </div>
                    </div>
                    {content.showBrandPanel && (
                        <LoginBrandPanel
                            content={content.brandPanel}
                        />
                    )}
                </div>

                <p className="sue-login-footer-note">
                    Books. Wellness. Growth.
                </p>
            </div>
        </section>
    )
}
