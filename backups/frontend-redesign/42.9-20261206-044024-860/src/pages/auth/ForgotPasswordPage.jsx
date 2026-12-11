
import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Link,
    Navigate,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    CheckCircle2,
    CircleAlert,
    KeyRound,
    Leaf,
    LoaderCircle,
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

import './ForgotPasswordPage.css'
import '../account/EditorialCustomer.css'

/* =========================================================
   SUE — FORGOT PASSWORD PAGE
   ========================================================= */

const SERVICE_STATUS = getAuthServiceStatus()

const DEFAULT_CONTENT = {
    eyebrow: 'Account Recovery',

    heading: 'Forgot your password?',

    description:
        'Enter the email address associated with your account and we will help you reset your password.',

    emailLabel: 'Email address',

    emailPlaceholder: 'Enter your email address',

    submitLabel: 'Send Reset Link',

    successHeading: 'Check your email',

    successDescription:
        'If an account exists for the email address you entered, you will receive instructions to reset your password.',

    resendLabel: 'Resend reset instructions',

    resendCooldownSeconds: 60,

    showBrandPanel: true,

    showSecurityNotice: true,

    showResend: true,

    showChangeEmail: true,

    showSupportLink: true,

    supportLabel: 'Contact our support team',

    brandPanel: {
        eyebrow: 'Books • Wellness • Growth',

        heading:
            'Your next chapter is waiting.',

        description:
            'Recover access to your account and continue exploring books, educational wellness resources and opportunities for personal growth.',

        image: '/images/hero/hero-main.webp',

        imageAlt:
            'A peaceful reading space with books and natural light',

        benefits: [
            'Recover access to your customer account',
            'Manage your orders and registrations',
            'Continue your journey with SUE',
        ],
    },

    seo: {
        title: 'Forgot Password | SUE',

        description:
            'Request password reset instructions for your SUE customer account.',
    },
}

/* =========================================================
   CONTENT NORMALIZATION
   ========================================================= */

function normalizeContent(content) {
    const source =
        content &&
            typeof content === 'object' &&
            !Array.isArray(content)
            ? content
            : {}

    const cooldown = Number(
        source.resendCooldownSeconds ??
        DEFAULT_CONTENT.resendCooldownSeconds
    )

    return {
        ...DEFAULT_CONTENT,
        ...source,

        resendCooldownSeconds:
            Number.isFinite(cooldown)
                ? Math.max(
                    30,
                    Math.min(
                        3600,
                        Math.ceil(cooldown)
                    )
                )
                : 60,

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
   EMAIL VALIDATION
   ========================================================= */

function normalizeEmail(value) {
    return typeof value === 'string'
        ? value.trim().toLowerCase()
        : ''
}

function validateEmail(value) {
    const email = normalizeEmail(value)

    if (!email) {
        return 'Enter your email address.'
    }

    if (
        email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
        return 'Enter a valid email address.'
    }

    return ''
}

/* =========================================================
   IMAGE VALIDATION
   ========================================================= */

function resolveImage(value) {
    const source =
        typeof value === 'string'
            ? value.trim()
            : value?.url ?? value?.src ?? ''

    if (
        typeof source !== 'string' ||
        !source ||
        source.includes('\\') ||
        /[\u0000-\u001f\u007f]/.test(source)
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
   AUTHENTICATION AVAILABILITY
   ========================================================= */

function isRecoveryAvailable(auth) {
    if (
        !auth ||
        auth.authAvailable !== true ||
        auth.isMock === true ||
        SERVICE_STATUS.isMock === true
    ) {
        return false
    }

    const status =
        auth.serviceStatus ?? SERVICE_STATUS

    const enabled =
        status.passwordResetEnabled ??
        status.passwordRecoveryEnabled ??
        status.forgotPasswordEnabled ??
        false

    return (
        enabled === true &&
        (
            typeof auth.forgotPassword === 'function' ||
            typeof auth.requestPasswordReset === 'function'
        )
    )
}

/* =========================================================
   PASSWORD RECOVERY REQUEST
   ========================================================= */

async function requestRecovery(auth, email) {
    if (
        typeof auth.forgotPassword === 'function'
    ) {
        return auth.forgotPassword(email)
    }

    if (
        typeof auth.requestPasswordReset === 'function'
    ) {
        return auth.requestPasswordReset(email)
    }

    throw new Error(
        'Password recovery is unavailable.'
    )
}

/* =========================================================
   ACCOUNT ENUMERATION PROTECTION
   ========================================================= */

function isAccountSpecificError(error) {
    const code = String(
        error?.code ?? ''
    ).toUpperCase()

    return [
        'CUSTOMER_NOT_FOUND',
        'ACCOUNT_NOT_FOUND',
        'USER_NOT_FOUND',
        'EMAIL_NOT_FOUND',
        'ACCOUNT_DISABLED',
        'ACCOUNT_SUSPENDED',
        'ACCOUNT_DEACTIVATED',
        'EMAIL_NOT_VERIFIED',
    ].includes(code)
}

function getRecoveryErrorMessage(error) {
    const status = Number(error?.status)

    if (
        status === 429 ||
        error?.code === 'RATE_LIMITED' ||
        error?.code === 'TOO_MANY_REQUESTS'
    ) {
        return (
            'Too many password reset requests. ' +
            'Please wait before trying again.'
        )
    }

    if (
        status === 503 ||
        error?.code === 'AUTH_DISABLED' ||
        error?.code === 'MOCK_AUTH_DISABLED'
    ) {
        return (
            'Password recovery is currently unavailable. ' +
            'Please try again later.'
        )
    }

    if (
        error?.code === 'NETWORK_ERROR' ||
        error?.code === 'REQUEST_TIMEOUT'
    ) {
        return getAuthErrorMessage(
            error,
            'Unable to connect. Please try again.'
        )
    }

    return (
        'Unable to process your request at the moment. ' +
        'Please try again later.'
    )
}

function resolveCooldown(result, fallback) {
    const retryAfter = Number(
        result?.retryAfterSeconds ??
        result?.details?.retryAfterSeconds ??
        0
    )

    if (
        !Number.isFinite(retryAfter) ||
        retryAfter < 0
    ) {
        return fallback
    }

    return Math.max(
        fallback,
        Math.ceil(retryAfter)
    )
}

/* =========================================================
   PAGE SEO
   ========================================================= */

function useForgotPasswordSeo(seo) {
    const title = seo.title

    const description = seo.description

    useEffect(() => {
        const previousTitle = document.title

        document.title =
            title || 'Forgot Password | SUE'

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
   RESEND COUNTDOWN
   ========================================================= */

function useResendCountdown() {
    const [availableAt, setAvailableAt] =
        useState(0)

    const [remainingSeconds, setRemainingSeconds] =
        useState(0)

    const availableAtRef = useRef(0)

    useEffect(() => {
        if (!availableAt) {
            return undefined
        }

        const interval = window.setInterval(() => {
            const remaining = Math.max(
                0,
                Math.ceil(
                    (
                        availableAt -
                        Date.now()
                    ) / 1000
                )
            )

            setRemainingSeconds(remaining)

            if (remaining === 0) {
                window.clearInterval(interval)
            }
        }, 1000)

        return () => {
            window.clearInterval(interval)
        }
    }, [availableAt])

    function start(seconds) {
        const duration = Math.max(
            0,
            Math.ceil(seconds)
        )

        const deadline =
            Date.now() + duration * 1000

        availableAtRef.current = deadline

        setAvailableAt(deadline)

        setRemainingSeconds(duration)
    }

    function canRequest() {
        return (
            Date.now() >= availableAtRef.current
        )
    }

    return {
        remainingSeconds,
        start,
        canRequest,
    }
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
                `sue-forgot-feedback ` +
                `sue-forgot-feedback--${type}`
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

function ForgotPasswordBrandPanel({
    content,
}) {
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
        <aside className="sue-forgot-brand sue-v2-auth-brand">
            <div className="sue-v2-auth-photo">
            {showImage && (
                <img
                    className="sue-forgot-brand-image"
                    src={image}
                    alt={content.imageAlt ?? ''}
                    onError={() =>
                        setFailedImage(image)
                    }
                />
            )}

            </div>

            <div className="sue-forgot-brand-content sue-v2-auth-brand-copy">
                <div className="sue-forgot-brand-icon">
                    <BookOpen
                        size={32}
                        strokeWidth={1.4}
                        aria-hidden="true"
                    />

                    <Leaf
                        size={19}
                        aria-hidden="true"
                    />
                </div>

                {content.eyebrow && (
                    <span className="sue-forgot-brand-eyebrow">
                        {content.eyebrow}
                    </span>
                )}

                <h2>{content.heading}</h2>

                {content.description && (
                    <p>{content.description}</p>
                )}

                {benefits.length > 0 && (
                    <ul className="sue-forgot-benefits">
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
   RECOVERY REQUEST FORM
   ========================================================= */

function RecoveryRequestForm({
    content,
    email,
    error,
    fieldError,
    available,
    busy,
    remainingSeconds,
    onEmailChange,
    onSubmit,
}) {
    const emailRef = useRef(null)

    const disabled =
        !available || busy

    function handleSubmit(event) {
        event.preventDefault()

        if (
            validateEmail(email)
        ) {
            emailRef.current?.focus()
        }

        onSubmit()
    }

    return (
        <>
            <div className="sue-forgot-feature-icon">
                <KeyRound
                    size={32}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-forgot-heading">
                <span className="sue-forgot-eyebrow">
                    {content.eyebrow}
                </span>

                <h1>{content.heading}</h1>

                <p>{content.description}</p>
            </div>

            {!available && (
                <FeedbackMessage
                    type="info"
                    message={
                        SERVICE_STATUS.isMock
                            ? 'Password recovery is unavailable in development preview mode.'
                            : 'Password recovery is currently unavailable.'
                    }
                />
            )}

            <FeedbackMessage message={error} />

            <form
                className="sue-forgot-form"
                onSubmit={handleSubmit}
                noValidate
                aria-busy={busy}
            >
                <div className="sue-forgot-field">
                    <label htmlFor="sue-forgot-email">
                        {content.emailLabel}
                    </label>

                    <div
                        className={
                            'sue-forgot-input-wrapper' +
                            (
                                fieldError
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
                            id="sue-forgot-email"
                            name="email"
                            type="email"
                            value={email}
                            placeholder={
                                content.emailPlaceholder
                            }
                            autoComplete="email"
                            autoCapitalize="none"
                            spellCheck={false}
                            maxLength={254}
                            disabled={disabled}
                            required
                            aria-invalid={
                                Boolean(fieldError)
                            }
                            aria-describedby={
                                fieldError
                                    ? 'sue-forgot-email-error'
                                    : undefined
                            }
                            onChange={(event) =>
                                onEmailChange(
                                    event.target.value
                                )
                            }
                        />
                    </div>

                    {fieldError && (
                        <span
                            id="sue-forgot-email-error"
                            className="sue-forgot-field-error"
                        >
                            {fieldError}
                        </span>
                    )}
                </div>

                <button
                    type="submit"
                    className="sue-forgot-submit"
                    disabled={
                        disabled ||
                        remainingSeconds > 0
                    }
                >
                    {busy ? (
                        <>
                            <LoaderCircle
                                size={20}
                                className="sue-forgot-spinner"
                                aria-hidden="true"
                            />

                            Sending instructions...
                        </>
                    ) : remainingSeconds > 0 ? (
                        <>
                            Try again in {remainingSeconds}s
                        </>
                    ) : (
                        <>
                            {content.submitLabel}

                            <ArrowRight
                                size={19}
                                aria-hidden="true"
                            />
                        </>
                    )}
                </button>
            </form>

            <Link
                to="/login"
                className="sue-forgot-back-button"
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                Back to sign in
            </Link>
        </>
    )
}

/* =========================================================
   RECOVERY CONFIRMATION
   ========================================================= */

function RecoveryConfirmation({
    content,
    email,
    available,
    busy,
    error,
    success,
    remainingSeconds,
    onResend,
    onChangeEmail,
}) {
    const headingRef = useRef(null)

    useEffect(() => {
        headingRef.current?.focus()
    }, [])

    return (
        <div className="sue-forgot-confirmation">
            <div className="sue-forgot-feature-icon">
                <Mail
                    size={34}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-forgot-heading">
                <span className="sue-forgot-eyebrow">
                    Password Recovery
                </span>

                <h1
                    ref={headingRef}
                    tabIndex={-1}
                >
                    {content.successHeading}
                </h1>

                <p>
                    {content.successDescription}
                </p>

                <strong className="sue-forgot-confirmation-email">
                    {email}
                </strong>
            </div>

            <FeedbackMessage message={error} />

            <FeedbackMessage
                type="success"
                message={success}
            />

            <div className="sue-forgot-instructions">
                <h2>What to do next</h2>

                <ol>
                    <li>
                        Check your email inbox.
                    </li>

                    <li>
                        Check your spam or junk folder
                        if you cannot find the message.
                    </li>

                    <li>
                        Follow the password reset
                        instructions in the email.
                    </li>
                </ol>
            </div>

            {content.showResend && (
                <div className="sue-forgot-resend">
                    <p>
                        Didn't receive the email?
                    </p>

                    <button
                        type="button"
                        className="sue-forgot-secondary-button"
                        onClick={onResend}
                        disabled={
                            !available ||
                            busy ||
                            remainingSeconds > 0
                        }
                    >
                        {busy ? (
                            <>
                                <LoaderCircle
                                    size={18}
                                    className="sue-forgot-spinner"
                                    aria-hidden="true"
                                />

                                Sending...
                            </>
                        ) : remainingSeconds > 0 ? (
                            `Resend in ${remainingSeconds}s`
                        ) : (
                            content.resendLabel
                        )}
                    </button>
                </div>
            )}

            {content.showChangeEmail && (
                <button
                    type="button"
                    className="sue-forgot-text-button"
                    onClick={onChangeEmail}
                    disabled={busy}
                >
                    Use a different email address
                </button>
            )}

            <Link
                to="/login"
                className="sue-forgot-submit"
            >
                Back to Sign In

                <ArrowRight
                    size={19}
                    aria-hidden="true"
                />
            </Link>
        </div>
    )
}

/* =========================================================
   SECURITY NOTICE
   ========================================================= */

function SecurityNotice() {
    return (
        <div className="sue-forgot-security">
            <ShieldCheck
                size={19}
                aria-hidden="true"
            />

            <p>
                Never share your password or password
                reset link with anyone. SUE will not
                ask you to disclose your password.

                {' '}

                <Link to="/privacy-policy">
                    Privacy Policy
                </Link>
            </p>
        </div>
    )
}

/* =========================================================
   SUPPORT SECTION
   ========================================================= */

function SupportSection({ content }) {
    return (
        <div className="sue-forgot-support">
            <p>Still having trouble?</p>

            <Link to="/contact">
                {content.supportLabel}
            </Link>
        </div>
    )
}

/* =========================================================
   SESSION LOADING
   ========================================================= */

function RecoveryLoading() {
    return (
        <div
            className="sue-forgot-loading"
            role="status"
        >
            <LoaderCircle
                size={32}
                className="sue-forgot-spinner"
                aria-hidden="true"
            />

            <p>Checking your session...</p>
        </div>
    )
}

/* =========================================================
   FORGOT PASSWORD PAGE
   ========================================================= */

export default function ForgotPasswordPage({
    content: providedContent,
}) {
    const auth = useOptionalAuth()

    const content =
        normalizeContent(providedContent)

    const [email, setEmail] =
        useState('')

    const [submittedEmail, setSubmittedEmail] =
        useState('')

    const [fieldError, setFieldError] =
        useState('')

    const [error, setError] =
        useState('')

    const [success, setSuccess] =
        useState('')

    const [isSubmitting, setIsSubmitting] =
        useState(false)

    const submittingRef = useRef(false)

    const mountedRef = useRef(false)

    const countdown = useResendCountdown()

    useForgotPasswordSeo(content.seo)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    const available =
        isRecoveryAvailable(auth)

    const busy =
        isSubmitting ||
        auth?.isSubmitting === true

    function handleEmailChange(value) {
        setEmail(value)

        setFieldError('')

        setError('')

        setSuccess('')
    }

    async function submitRecovery({
        resend = false,
    } = {}) {
        if (
            !available ||
            busy ||
            submittingRef.current ||
            !countdown.canRequest()
        ) {
            return
        }

        const targetEmail = normalizeEmail(
            resend
                ? submittedEmail
                : email
        )

        const validationError =
            validateEmail(targetEmail)

        setError('')

        setSuccess('')

        setFieldError(validationError)

        if (validationError) {
            return
        }

        submittingRef.current = true

        setIsSubmitting(true)

        try {
            auth.clearError?.()

            const result =
                await requestRecovery(
                    auth,
                    targetEmail
                )

            if (!mountedRef.current) {
                return
            }

            if (
                result?.success === false ||
                result?.accepted === false
            ) {
                throw new Error(
                    'Password recovery request rejected.'
                )
            }

            setSubmittedEmail(targetEmail)

            countdown.start(
                resolveCooldown(
                    result,
                    content.resendCooldownSeconds
                )
            )

            if (resend) {
                setSuccess(
                    'If an eligible account exists, new reset instructions will be sent.'
                )
            }
        } catch (requestError) {
            if (
                !mountedRef.current ||
                isRequestCancelled(requestError)
            ) {
                return
            }

            /*
             * Present the same confirmation for
             * account-specific failures.
             *
             * The backend must independently
             * prevent account enumeration.
             */

            if (
                isAccountSpecificError(
                    requestError
                )
            ) {
                setSubmittedEmail(targetEmail)

                countdown.start(
                    content.resendCooldownSeconds
                )

                if (resend) {
                    setSuccess(
                        'If an eligible account exists, new reset instructions will be sent.'
                    )
                }

                return
            }

            if (
                Number(requestError?.status) === 429 ||
                requestError?.code === 'RATE_LIMITED' ||
                requestError?.code === 'TOO_MANY_REQUESTS'
            ) {
                countdown.start(
                    resolveCooldown(
                        requestError,
                        content.resendCooldownSeconds
                    )
                )
            }

            setError(
                getRecoveryErrorMessage(
                    requestError
                )
            )
        } finally {
            submittingRef.current = false

            if (mountedRef.current) {
                setIsSubmitting(false)
            }
        }
    }

    function handleChangeEmail() {
        if (busy) {
            return
        }

        setSubmittedEmail('')

        setEmail('')

        setError('')

        setSuccess('')

        setFieldError('')

        auth?.clearError?.()

        /*
         * Preserve the existing cooldown.
         * Changing email does not reset it.
         */
    }

    if (auth?.isAuthenticated) {
        return (
            <Navigate
                to="/account"
                replace
            />
        )
    }

    return (
        <section className="sue-forgot-page sue-v2-auth sue-v2-auth-forgot">
            <div className="sue-forgot-container">
                <Link
                    to="/"
                    className="sue-forgot-home-link"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to home
                </Link>

                <div
                    className={
                        'sue-forgot-layout sue-v2-auth-layout' +
                        (
                            !content.showBrandPanel
                                ? ' sue-forgot-layout--single sue-v2-auth-single'
                                : ''
                        )
                    }
                >
                    <div className="sue-forgot-main sue-v2-auth-main">
                        <div className="sue-forgot-card sue-v2-auth-card">
                            {auth?.isInitializing ? (
                                <RecoveryLoading />
                            ) : submittedEmail ? (
                                <RecoveryConfirmation
                                    content={content}
                                    email={submittedEmail}
                                    available={available}
                                    busy={busy}
                                    error={error}
                                    success={success}
                                    remainingSeconds={
                                        countdown.remainingSeconds
                                    }
                                    onResend={() =>
                                        submitRecovery({
                                            resend: true,
                                        })
                                    }
                                    onChangeEmail={
                                        handleChangeEmail
                                    }
                                />
                            ) : (
                                <RecoveryRequestForm
                                    content={content}
                                    email={email}
                                    error={error}
                                    fieldError={fieldError}
                                    available={available}
                                    busy={busy}
                                    remainingSeconds={
                                        countdown.remainingSeconds
                                    }
                                    onEmailChange={
                                        handleEmailChange
                                    }
                                    onSubmit={() =>
                                        submitRecovery()
                                    }
                                />
                            )}

                            {!auth?.isInitializing && (
                                <>
                                    {content.showSecurityNotice && (
                                        <SecurityNotice />
                                    )}

                                    {content.showSupportLink && (
                                        <SupportSection
                                            content={content}
                                        />
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                    {content.showBrandPanel && (
                        <ForgotPasswordBrandPanel
                            content={content.brandPanel}
                        />
                    )}
                </div>

                <p className="sue-forgot-footer-note">
                    Books. Wellness. Growth.
                </p>
            </div>
        </section>
    )
}
