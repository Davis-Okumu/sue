import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    BookOpen,
    Mail,
    LockKeyhole,
    Eye,
    EyeOff,
    ShieldCheck,
    AlertCircle,
    LoaderCircle,
    ArrowRight,
} from 'lucide-react'

import { useAdminAuth } from './useAdminAuth.js'

import './LoginPage.css'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateForm(values) {
    const errors = {}

    const email = values.email.trim()

    if (!email) {
        errors.email = 'Enter your email address.'
    } else if (
        email.length > 254 ||
        !EMAIL_PATTERN.test(email)
    ) {
        errors.email = 'Enter a valid email address.'
    }

    if (!values.password) {
        errors.password = 'Enter your password.'
    } else if (
        new TextEncoder().encode(values.password).length > 72
    ) {
        errors.password = 'The password is too long.'
    }

    return errors
}

function getLoginError(error) {
    if (error?.status === 401) {
        return 'The email address or password is incorrect.'
    }

    if (error?.status === 429) {
        return 'Too many login attempts. Please try again later.'
    }

    if (error?.status === 403) {
        return 'The sign-in request was rejected. Refresh the page and try again.'
    }

    if (
        error?.code === 'NETWORK_ERROR' ||
        error?.code === 'REQUEST_TIMEOUT' ||
        error?.status >= 500
    ) {
        return 'The administration service is unavailable. Please try again.'
    }

    return 'Unable to sign in. Please check your details and try again.'
}

export function LoginPage() {
    const {
        login,
        busy,
        error: authError,
        clearError,
    } = useAdminAuth()

    const [values, setValues] = useState({
        email: '',
        password: '',
    })

    const [errors, setErrors] = useState({})
    const [submitError, setSubmitError] = useState('')
    const [showPassword, setShowPassword] = useState(false)

    const emailRef = useRef(null)
    const passwordRef = useRef(null)
    const submittingRef = useRef(false)

    useEffect(() => {
        document.title = 'Sign in | SUE Administration'
    }, [])

    function updateField(name, value) {
        setValues((previous) => ({
            ...previous,
            [name]: value,
        }))

        setErrors((previous) => ({
            ...previous,
            [name]: undefined,
        }))

        setSubmitError('')
        clearError()
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (busy || submittingRef.current) {
            return
        }

        const nextErrors = validateForm(values)

        setErrors(nextErrors)
        setSubmitError('')
        clearError()

        if (Object.keys(nextErrors).length > 0) {
            if (nextErrors.email) {
                emailRef.current?.focus()
            } else {
                passwordRef.current?.focus()
            }

            return
        }

        submittingRef.current = true

        try {
            await login({
                email: values.email.trim(),
                password: values.password,
            })
        } catch (error) {
            setSubmitError(getLoginError(error))

            setValues((previous) => ({
                ...previous,
                password: '',
            }))

            setShowPassword(false)
        } finally {
            submittingRef.current = false
        }
    }

    const visibleError = submitError || authError

    return (
        <main className="login-page">

            {/* ==========================================
                LEFT PANEL — BRAND EXPERIENCE
            ========================================== */}

            <section
                className="login-visual"
                aria-label="About SUE"
            >
                <header className="login-visual-top">
                    <div className="login-brand">
                        <div className="login-brand-icon">
                            <BookOpen
                                size={25}
                                strokeWidth={1.6}
                                aria-hidden="true"
                            />
                        </div>

                        <div className="login-brand-text">
                            <span className="login-brand-name">
                                SUE
                            </span>

                            <span className="login-brand-label">
                                Administration
                            </span>
                        </div>
                    </div>

                    <span className="login-portal-label">
                        <span
                            className="login-portal-dot"
                            aria-hidden="true"
                        />

                        Secure admin portal
                    </span>
                </header>

                <div className="login-visual-content">
                    <span className="login-overline">
                        Purpose behind every page
                    </span>

                    <h2 className="login-visual-heading">
                        Inspiring minds.
                        <br />

                        <span>
                            Nurturing lives.
                        </span>
                    </h2>

                    <p className="login-visual-description">
                        Your central workspace for managing books,
                        mental wellness programmes, content,
                        customers and the SUE community.
                    </p>

                    <div className="login-feature">
                        <div className="login-feature-icon">
                            <ShieldCheck
                                size={23}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />
                        </div>

                        <div className="login-feature-content">
                            <strong>
                                Secure by design
                            </strong>

                            <span>
                                Protected access for authorized
                                administrators.
                            </span>
                        </div>
                    </div>
                </div>

                <footer className="login-visual-footer">
                    <span>SUE</span>

                    <span>
                        Management portal
                    </span>
                </footer>

                <div
                    className="login-visual-decoration"
                    aria-hidden="true"
                >
                    <span />
                    <span />
                    <span />
                </div>
            </section>

            {/* ==========================================
                RIGHT PANEL — AUTHENTICATION
            ========================================== */}

            <section
                className="login-panel"
                aria-labelledby="login-heading"
            >
                <div className="login-mobile-brand">
                    <div className="login-brand-icon">
                        <BookOpen
                            size={23}
                            strokeWidth={1.7}
                            aria-hidden="true"
                        />
                    </div>

                    <div className="login-brand-text">
                        <span className="login-brand-name">
                            SUE
                        </span>

                        <span className="login-brand-label">
                            Administration
                        </span>
                    </div>
                </div>

                <div className="login-container">
                    <div className="login-card">
                        <div className="login-heading">
                            <span className="login-form-overline">
                                Administrator access
                            </span>

                            <h1 id="login-heading">
                                Welcome back
                            </h1>

                            <p>
                                Sign in to your SUE administration
                                workspace.
                            </p>
                        </div>

                        {visibleError && (
                            <div
                                className="login-error"
                                role="alert"
                            >
                                <AlertCircle
                                    size={18}
                                    aria-hidden="true"
                                />

                                <span>
                                    {visibleError}
                                </span>
                            </div>
                        )}

                        <form
                            className="login-form"
                            onSubmit={handleSubmit}
                            noValidate
                            aria-busy={busy}
                        >
                            {/* EMAIL ADDRESS */}

                            <div className="login-field">
                                <label htmlFor="admin-email">
                                    Email address
                                </label>

                                <div
                                    className={
                                        `login-input-wrapper ${errors.email
                                            ? 'login-input-invalid'
                                            : ''
                                        }`
                                    }
                                >
                                    <Mail
                                        size={18}
                                        strokeWidth={1.7}
                                        aria-hidden="true"
                                    />

                                    <input
                                        ref={emailRef}
                                        id="admin-email"
                                        name="email"
                                        type="email"
                                        autoComplete="username"
                                        placeholder="Enter your email address"
                                        value={values.email}
                                        maxLength={254}
                                        required
                                        disabled={busy}
                                        aria-invalid={
                                            Boolean(errors.email)
                                        }
                                        aria-describedby={
                                            errors.email
                                                ? 'admin-email-error'
                                                : undefined
                                        }
                                        onChange={(event) =>
                                            updateField(
                                                'email',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </div>

                                {errors.email && (
                                    <p
                                        id="admin-email-error"
                                        className="login-field-error"
                                    >
                                        {errors.email}
                                    </p>
                                )}
                            </div>

                            {/* PASSWORD */}

                            <div className="login-field">
                                <label htmlFor="admin-password">
                                    Password
                                </label>

                                <div
                                    className={
                                        `login-input-wrapper ${errors.password
                                            ? 'login-input-invalid'
                                            : ''
                                        }`
                                    }
                                >
                                    <LockKeyhole
                                        size={18}
                                        strokeWidth={1.7}
                                        aria-hidden="true"
                                    />

                                    <input
                                        ref={passwordRef}
                                        id="admin-password"
                                        name="password"
                                        type={
                                            showPassword
                                                ? 'text'
                                                : 'password'
                                        }
                                        autoComplete="current-password"
                                        placeholder="Enter your password"
                                        value={values.password}
                                        maxLength={72}
                                        required
                                        disabled={busy}
                                        aria-invalid={
                                            Boolean(errors.password)
                                        }
                                        aria-describedby={
                                            errors.password
                                                ? 'admin-password-error'
                                                : undefined
                                        }
                                        onChange={(event) =>
                                            updateField(
                                                'password',
                                                event.target.value,
                                            )
                                        }
                                    />

                                    <button
                                        type="button"
                                        className="login-password-toggle"
                                        aria-label={
                                            showPassword
                                                ? 'Hide password'
                                                : 'Show password'
                                        }
                                        aria-pressed={showPassword}
                                        disabled={busy}
                                        onClick={() =>
                                            setShowPassword(
                                                (previous) => !previous,
                                            )
                                        }
                                    >
                                        {showPassword ? (
                                            <EyeOff
                                                size={18}
                                                strokeWidth={1.7}
                                                aria-hidden="true"
                                            />
                                        ) : (
                                            <Eye
                                                size={18}
                                                strokeWidth={1.7}
                                                aria-hidden="true"
                                            />
                                        )}
                                    </button>
                                </div>

                                {errors.password && (
                                    <p
                                        id="admin-password-error"
                                        className="login-field-error"
                                    >
                                        {errors.password}
                                    </p>
                                )}
                            </div>

                            {/* SUBMIT BUTTON */}

                            <button
                                type="submit"
                                className="login-submit"
                                disabled={busy}
                            >
                                {busy ? (
                                    <>
                                        <LoaderCircle
                                            size={19}
                                            className="login-spinner"
                                            aria-hidden="true"
                                        />

                                        <span>
                                            Signing in...
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <span>
                                            Sign in
                                        </span>

                                        <ArrowRight
                                            size={17}
                                            strokeWidth={1.8}
                                            aria-hidden="true"
                                        />
                                    </>
                                )}
                            </button>
                        </form>

                        {/* SECURITY INFORMATION */}

                        <div className="login-security">
                            <span>
                                <ShieldCheck
                                    size={16}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                />

                                Protected administrator access
                            </span>

                            <span className="login-security-label">
                                Secure portal
                            </span>
                        </div>
                    </div>
                </div>

                {/* COPYRIGHT */}

                <footer className="login-footer">
                    <span>
                        © {new Date().getFullYear()} SUE
                    </span>

                    <span>
                        Authorized personnel only
                    </span>
                </footer>
            </section>
        </main>
    )
}

export default LoginPage