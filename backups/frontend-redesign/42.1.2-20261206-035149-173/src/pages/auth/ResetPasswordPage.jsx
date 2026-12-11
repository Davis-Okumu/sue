
import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Link,
    useSearchParams,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Check,
    CheckCircle2,
    CircleAlert,
    Eye,
    EyeOff,
    KeyRound,
    Leaf,
    LoaderCircle,
    LockKeyhole,
    ShieldCheck,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../../hooks/useAuth.js'

import {
    getAuthServiceStatus,
} from '../../services/auth.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './ResetPasswordPage.css'
import '../account/EditorialCustomer.css'

/* =========================================================
   SUE — RESET PASSWORD PAGE
   ========================================================= */

const SERVICE_STATUS = getAuthServiceStatus()

const DEFAULT_CONTENT = {
    eyebrow: 'Account Security',

    heading: 'Create a new password',

    description:
        'Choose a new password to recover access to your SUE account.',

    submitLabel: 'Reset Password',

    successHeading: 'Password successfully reset',

    successDescription:
        'Your password has been updated. You can now sign in using your new password.',

    invalidHeading: 'Reset link unavailable',

    invalidDescription:
        'This password reset link is invalid, expired or has already been used. Request a new link to continue.',

    showBrandPanel: true,

    showPasswordRequirements: true,

    showSecurityNotice: true,

    showSupportLink: true,

    brandPanel: {
        eyebrow: 'Books • Wellness • Growth',

        heading: 'A fresh start for your next chapter.',

        description:
            'Secure your account and continue exploring books, educational wellness resources and opportunities for personal growth.',

        image: '/images/hero/hero-main.webp',

        imageAlt:
            'A peaceful reading space with books and natural light',

        benefits: [
            'Recover access to your customer account',
            'Keep your account information protected',
            'Continue your journey with SUE',
        ],
    },

    seo: {
        title: 'Reset Password | SUE',

        description:
            'Securely reset your SUE customer account password.',
    },
}

const DEFAULT_PASSWORD_POLICY = {
    minLength: 12,
    maxLength: 128,
    requireUppercase: false,
    requireLowercase: false,
    requireNumber: false,
    requireSpecialCharacter: false,
}

const INITIAL_FORM = {
    password: '',
    confirmPassword: '',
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
   RESET TOKEN VALIDATION
   ========================================================= */

function normalizeResetToken(value) {
    if (
        typeof value !== 'string' ||
        value.length < 16 ||
        value.length > 2048 ||
        /[\s\u0000-\u001f\u007f]/.test(value)
    ) {
        return ''
    }

    return value
}

function getResetToken(searchParams) {
    const tokens = searchParams.getAll('token')

    if (tokens.length !== 1) {
        return ''
    }

    return normalizeResetToken(tokens[0])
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
   PASSWORD POLICY
   ========================================================= */

function normalizePasswordPolicy(policy) {
    const source =
        policy && typeof policy === 'object'
            ? policy
            : {}

    const minimum = Number(
        source.minLength ??
        source.minimumLength ??
        DEFAULT_PASSWORD_POLICY.minLength
    )

    const maximum = Number(
        source.maxLength ??
        source.maximumLength ??
        DEFAULT_PASSWORD_POLICY.maxLength
    )

    const minLength =
        Number.isInteger(minimum) &&
            minimum >= 8 &&
            minimum <= 128
            ? minimum
            : DEFAULT_PASSWORD_POLICY.minLength

    const maxLength =
        Number.isInteger(maximum) &&
            maximum >= minLength &&
            maximum <= 1024
            ? maximum
            : Math.max(
                minLength,
                DEFAULT_PASSWORD_POLICY.maxLength
            )

    return {
        minLength,
        maxLength,

        requireUppercase:
            source.requireUppercase === true,

        requireLowercase:
            source.requireLowercase === true,

        requireNumber:
            source.requireNumber === true ||
            source.requireDigit === true,

        requireSpecialCharacter:
            source.requireSpecialCharacter === true ||
            source.requireSpecial === true ||
            source.requireSymbol === true,
    }
}

function getPasswordRequirements(
    password,
    policy
) {
    const requirements = [
        {
            id: 'minimum-length',

            label:
                `At least ${policy.minLength} characters`,

            met:
                password.length >= policy.minLength,
        },
        {
            id: 'maximum-length',

            label:
                `No more than ${policy.maxLength} characters`,

            met:
                password.length > 0 &&
                password.length <= policy.maxLength,
        },
    ]

    if (policy.requireUppercase) {
        requirements.push({
            id: 'uppercase',
            label: 'One uppercase letter',
            met: /[A-Z]/.test(password),
        })
    }

    if (policy.requireLowercase) {
        requirements.push({
            id: 'lowercase',
            label: 'One lowercase letter',
            met: /[a-z]/.test(password),
        })
    }

    if (policy.requireNumber) {
        requirements.push({
            id: 'number',
            label: 'One number',
            met: /\d/.test(password),
        })
    }

    if (policy.requireSpecialCharacter) {
        requirements.push({
            id: 'special-character',
            label: 'One special character',
            met: /[^a-zA-Z0-9\s]/.test(password),
        })
    }

    return requirements
}

/* =========================================================
   FORM VALIDATION
   ========================================================= */

function validateResetForm(form, policy) {
    const errors = {}

    const requirements =
        getPasswordRequirements(
            form.password,
            policy
        )

    if (!form.password) {
        errors.password =
            'Enter your new password.'
    } else if (
        requirements.some(
            (requirement) => !requirement.met
        )
    ) {
        errors.password =
            'Your password must meet the listed requirements.'
    }

    if (!form.confirmPassword) {
        errors.confirmPassword =
            'Confirm your new password.'
    } else if (
        form.password !== form.confirmPassword
    ) {
        errors.confirmPassword =
            'The passwords do not match.'
    }

    return errors
}

/* =========================================================
   AUTHENTICATION AVAILABILITY
   ========================================================= */

function isResetAvailable(auth) {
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
        false

    return (
        enabled === true &&
        typeof auth.resetPassword === 'function'
    )
}

/* =========================================================
   RESET ERROR HANDLING
   ========================================================= */

function isInvalidTokenError(error) {
    const code = String(
        error?.code ?? ''
    ).toUpperCase()

    return [
        'INVALID_TOKEN',
        'TOKEN_EXPIRED',
        'TOKEN_ALREADY_USED',
        'INVALID_RESET_TOKEN',
        'RESET_TOKEN_EXPIRED',
        'RESET_TOKEN_USED',
        'RESET_TOKEN_INVALID',
        'RESET_TOKEN_NOT_FOUND',
        'PASSWORD_RESET_TOKEN_INVALID',
        'PASSWORD_RESET_TOKEN_EXPIRED',
        'PASSWORD_RESET_TOKEN_USED',
    ].includes(code)
}

function normalizeFieldErrors(error) {
    const fields =
        error?.details?.fields ?? {}

    const normalized = {}

    for (const field of Object.keys(INITIAL_FORM)) {
        const value = fields[field]

        if (typeof value === 'string') {
            normalized[field] = value
        } else if (
            Array.isArray(value) &&
            typeof value[0] === 'string'
        ) {
            normalized[field] = value[0]
        }
    }

    return normalized
}

function getResetErrorMessage(error) {
    const status = Number(error?.status)

    const code = String(
        error?.code ?? ''
    ).toUpperCase()

    if (
        status === 429 ||
        code === 'RATE_LIMITED' ||
        code === 'TOO_MANY_REQUESTS'
    ) {
        return (
            'Too many attempts. Please wait ' +
            'before trying again.'
        )
    }

    if (
        code === 'PASSWORD_REUSED' ||
        code === 'PASSWORD_PREVIOUSLY_USED'
    ) {
        return (
            'Choose a password that you have ' +
            'not previously used for this account.'
        )
    }

    if (
        code === 'WEAK_PASSWORD' ||
        code === 'PASSWORD_POLICY_VIOLATION' ||
        code === 'PASSWORD_COMPROMISED'
    ) {
        return (
            'Choose a stronger, unique password ' +
            'that meets the account security requirements.'
        )
    }

    if (
        code === 'NETWORK_ERROR' ||
        code === 'REQUEST_TIMEOUT'
    ) {
        return (
            'Unable to connect. Check your internet ' +
            'connection and try again.'
        )
    }

    if (
        status === 503 ||
        code === 'AUTH_DISABLED' ||
        code === 'MOCK_AUTH_DISABLED'
    ) {
        return (
            'Password recovery is currently unavailable. ' +
            'Please try again later.'
        )
    }

    return (
        'Unable to reset your password. ' +
        'Please try again or request a new reset link.'
    )
}

/* =========================================================
   PAGE METADATA
   ========================================================= */

function useResetPasswordSeo(seo) {
    const title = seo.title

    const description = seo.description

    useEffect(() => {
        const previousTitle = document.title

        document.title =
            title || 'Reset Password | SUE'

        const definitions = [
            {
                name: 'description',
                content: description || '',
            },
            {
                name: 'robots',
                content: 'noindex, nofollow',
            },
            {
                name: 'referrer',
                content: 'no-referrer',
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
                `sue-reset-feedback ` +
                `sue-reset-feedback--${type}`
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

function ResetPasswordBrandPanel({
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
        <aside className="sue-reset-brand sue-v2-auth-brand">
            <div className="sue-v2-auth-photo">
            {showImage && (
                <img
                    className="sue-reset-brand-image"
                    src={image}
                    alt={content.imageAlt ?? ''}
                    referrerPolicy="no-referrer"
                    onError={() =>
                        setFailedImage(image)
                    }
                />
            )}

            </div>

            <div className="sue-reset-brand-content sue-v2-auth-brand-copy">
                <div className="sue-reset-brand-icon">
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

                <span className="sue-reset-brand-eyebrow">
                    {content.eyebrow}
                </span>

                <h2>{content.heading}</h2>

                <p>{content.description}</p>

                {benefits.length > 0 && (
                    <ul className="sue-reset-benefits">
                        {benefits.map(
                            (benefit, index) => (
                                <li
                                    key={`${index}-${benefit}`}
                                >
                                    <CheckCircle2
                                        size={19}
                                        aria-hidden="true"
                                    />

                                    <span>{benefit}</span>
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
   PASSWORD FIELD
   ========================================================= */

function PasswordField({
    name,
    label,
    value,
    placeholder,
    error,
    disabled,
    maxLength,
    describedBy,
    onChange,
}) {
    const [visible, setVisible] =
        useState(false)

    const id = `sue-reset-${name}`

    const descriptionIds = [
        error ? `${id}-error` : null,
        describedBy,
    ].filter(Boolean).join(' ')

    return (
        <div className="sue-reset-field">
            <label htmlFor={id}>
                {label}
            </label>

            <div
                className={
                    'sue-reset-input-wrapper' +
                    (error ? ' has-error' : '')
                }
            >
                <LockKeyhole
                    size={18}
                    aria-hidden="true"
                />

                <input
                    id={id}
                    name={name}
                    type={
                        visible
                            ? 'text'
                            : 'password'
                    }
                    value={value}
                    placeholder={placeholder}
                    autoComplete="new-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={maxLength}
                    disabled={disabled}
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                        descriptionIds || undefined
                    }
                    onChange={(event) =>
                        onChange(
                            name,
                            event.target.value
                        )
                    }
                />

                <button
                    type="button"
                    className="sue-reset-password-toggle"
                    disabled={disabled}
                    aria-label={
                        visible
                            ? `Hide ${label.toLowerCase()}`
                            : `Show ${label.toLowerCase()}`
                    }
                    onClick={() =>
                        setVisible(
                            (current) => !current
                        )
                    }
                >
                    {visible
                        ? <EyeOff size={18} />
                        : <Eye size={18} />
                    }
                </button>
            </div>

            {error && (
                <span
                    id={`${id}-error`}
                    className="sue-reset-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   PASSWORD REQUIREMENTS
   ========================================================= */

function PasswordRequirements({
    password,
    policy,
}) {
    const requirements =
        getPasswordRequirements(
            password,
            policy
        )

    return (
        <div
            id="sue-reset-password-requirements"
            className="sue-reset-password-requirements"
        >
            <p>Password requirements</p>

            <ul>
                {requirements.map(
                    (requirement) => (
                        <li
                            key={requirement.id}
                            className={
                                requirement.met
                                    ? 'is-met'
                                    : ''
                            }
                        >
                            <span
                                className="sue-reset-requirement-icon"
                                aria-hidden="true"
                            >
                                {requirement.met && (
                                    <Check size={12} />
                                )}
                            </span>

                            <span>
                                {requirement.label}

                                <span className="sue-reset-sr-only">
                                    {requirement.met
                                        ? ' — Met'
                                        : ' — Not met'
                                    }
                                </span>
                            </span>
                        </li>
                    )
                )}
            </ul>
        </div>
    )
}

/* =========================================================
   RESET PASSWORD FORM
   ========================================================= */

function ResetPasswordForm({
    auth,
    content,
    token,
    onCompleted,
    onInvalidToken,
}) {
    const [form, setForm] =
        useState(INITIAL_FORM)

    const [errors, setErrors] =
        useState({})

    const [message, setMessage] =
        useState('')

    const [isSubmitting, setIsSubmitting] =
        useState(false)

    const formRef = useRef(null)

    const submittingRef = useRef(false)

    const mountedRef = useRef(false)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    const policy =
        normalizePasswordPolicy(
            auth?.passwordPolicy
        )

    const available =
        isResetAvailable(auth)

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

            ...(field === 'password'
                ? {
                    confirmPassword: undefined,
                }
                : {}
            ),
        }))

        setMessage('')
    }

    function focusFirstError(validationErrors) {
        const firstField =
            Object.keys(validationErrors)[0]

        if (firstField) {
            formRef.current
                ?.elements
                ?.namedItem(firstField)
                ?.focus()
        }
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            disabled ||
            submittingRef.current ||
            !token
        ) {
            return
        }

        const validationErrors =
            validateResetForm(
                form,
                policy
            )

        setErrors(validationErrors)

        setMessage('')

        if (
            Object.keys(validationErrors).length
        ) {
            focusFirstError(validationErrors)

            return
        }

        submittingRef.current = true

        setIsSubmitting(true)

        try {
            auth.clearError?.()

            const result =
                await auth.resetPassword({
                    token,

                    password:
                        form.password,

                    confirmPassword:
                        form.confirmPassword,
                })

            if (!mountedRef.current) {
                return
            }

            if (
                result?.success === false ||
                result?.reset === false ||
                result?.passwordReset === false
            ) {
                throw new Error(
                    'Password reset was not completed.'
                )
            }

            /*
             * A resolved authentication service
             * request represents server acceptance.
             *
             * The service must reject unsuccessful
             * responses rather than silently resolving.
             */

            setForm(INITIAL_FORM)

            setErrors({})

            onCompleted()
        } catch (error) {
            if (
                !mountedRef.current ||
                isRequestCancelled(error)
            ) {
                return
            }

            if (isInvalidTokenError(error)) {
                setForm(INITIAL_FORM)

                onInvalidToken()

                return
            }

            const fieldErrors =
                normalizeFieldErrors(error)

            setErrors(fieldErrors)

            setMessage(
                getResetErrorMessage(error)
            )

            focusFirstError(fieldErrors)
        } finally {
            submittingRef.current = false

            if (mountedRef.current) {
                setIsSubmitting(false)
            }
        }
    }

    return (
        <>
            <div className="sue-reset-feature-icon">
                <KeyRound
                    size={32}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-reset-heading">
                <span className="sue-reset-eyebrow">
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

            <FeedbackMessage message={message} />

            <form
                ref={formRef}
                className="sue-reset-form"
                onSubmit={handleSubmit}
                noValidate
                aria-busy={busy}
            >
                <PasswordField
                    name="password"
                    label="New password"
                    value={form.password}
                    placeholder="Enter your new password"
                    error={errors.password}
                    disabled={disabled}
                    maxLength={policy.maxLength}
                    describedBy={
                        content.showPasswordRequirements
                            ? 'sue-reset-password-requirements'
                            : undefined
                    }
                    onChange={updateField}
                />

                {content.showPasswordRequirements && (
                    <PasswordRequirements
                        password={form.password}
                        policy={policy}
                    />
                )}

                <PasswordField
                    name="confirmPassword"
                    label="Confirm new password"
                    value={form.confirmPassword}
                    placeholder="Confirm your new password"
                    error={errors.confirmPassword}
                    disabled={disabled}
                    maxLength={policy.maxLength}
                    onChange={updateField}
                />

                {form.confirmPassword &&
                    form.password === form.confirmPassword && (
                        <div
                            className="sue-reset-password-match"
                            role="status"
                        >
                            <CheckCircle2
                                size={16}
                                aria-hidden="true"
                            />

                            Passwords match
                        </div>
                    )}

                <button
                    type="submit"
                    className="sue-reset-submit"
                    disabled={disabled}
                >
                    {busy ? (
                        <>
                            <LoaderCircle
                                size={20}
                                className="sue-reset-spinner"
                                aria-hidden="true"
                            />

                            Resetting password...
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
                className="sue-reset-back-button"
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
   PASSWORD RESET SUCCESS
   ========================================================= */

function ResetSuccess({ content }) {
    const headingRef = useRef(null)

    useEffect(() => {
        headingRef.current?.focus()
    }, [])

    return (
        <div className="sue-reset-result">
            <div
                className={
                    'sue-reset-feature-icon ' +
                    'sue-reset-feature-icon--success'
                }
            >
                <CheckCircle2
                    size={38}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-reset-heading">
                <span className="sue-reset-eyebrow">
                    Password Updated
                </span>

                <h1
                    ref={headingRef}
                    tabIndex={-1}
                >
                    {content.successHeading}
                </h1>

                <p>{content.successDescription}</p>
            </div>

            <div className="sue-reset-result-notice">
                <ShieldCheck
                    size={22}
                    aria-hidden="true"
                />

                <p>
                    Use your new password when signing
                    in. For your security, choose a
                    unique password that you do not
                    use on other websites.
                </p>
            </div>

            <Link
                to="/login"
                className="sue-reset-submit"
                replace
            >
                Continue to Sign In

                <ArrowRight
                    size={19}
                    aria-hidden="true"
                />
            </Link>

            <Link
                to="/"
                className="sue-reset-back-button"
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                Return to home
            </Link>
        </div>
    )
}

/* =========================================================
   INVALID OR EXPIRED RESET LINK
   ========================================================= */

function InvalidResetLink({ content }) {
    const headingRef = useRef(null)

    useEffect(() => {
        headingRef.current?.focus()
    }, [])

    return (
        <div className="sue-reset-result">
            <div
                className={
                    'sue-reset-feature-icon ' +
                    'sue-reset-feature-icon--warning'
                }
            >
                <CircleAlert
                    size={36}
                    strokeWidth={1.5}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-reset-heading">
                <span className="sue-reset-eyebrow">
                    Account Recovery
                </span>

                <h1
                    ref={headingRef}
                    tabIndex={-1}
                >
                    {content.invalidHeading}
                </h1>

                <p>{content.invalidDescription}</p>
            </div>

            <Link
                to="/forgot-password"
                className="sue-reset-submit"
                replace
            >
                Request a New Reset Link

                <ArrowRight
                    size={19}
                    aria-hidden="true"
                />
            </Link>

            <Link
                to="/login"
                className="sue-reset-back-button"
            >
                <ArrowLeft
                    size={17}
                    aria-hidden="true"
                />

                Back to sign in
            </Link>
        </div>
    )
}

/* =========================================================
   SECURITY NOTICE
   ========================================================= */

function SecurityNotice() {
    return (
        <div className="sue-reset-security">
            <ShieldCheck
                size={19}
                aria-hidden="true"
            />

            <p>
                Never share your password or password
                reset link. SUE will not ask you to
                disclose your password.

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

function SupportSection() {
    return (
        <div className="sue-reset-support">
            <p>Still having trouble?</p>

            <Link to="/contact">
                Contact our support team
            </Link>
        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function ResetLoading() {
    return (
        <div
            className="sue-reset-loading"
            role="status"
        >
            <LoaderCircle
                size={32}
                className="sue-reset-spinner"
                aria-hidden="true"
            />

            <p>Preparing password recovery...</p>
        </div>
    )
}

/* =========================================================
   RESET PASSWORD EXPERIENCE
   ========================================================= */

function ResetPasswordExperience({
    auth,
    content,
    initialToken,
}) {
    const [token, setToken] =
        useState(initialToken)

    const [status, setStatus] =
        useState(
            initialToken
                ? 'ready'
                : 'invalid'
        )

    function handleCompleted() {
        setToken('')

        setStatus('success')
    }

    function handleInvalidToken() {
        setToken('')

        setStatus('invalid')
    }

    if (status === 'success') {
        return (
            <ResetSuccess
                content={content}
            />
        )
    }

    if (
        status === 'invalid' ||
        !token
    ) {
        return (
            <InvalidResetLink
                content={content}
            />
        )
    }

    if (auth?.isInitializing) {
        return <ResetLoading />
    }

    return (
        <ResetPasswordForm
            auth={auth}
            content={content}
            token={token}
            onCompleted={handleCompleted}
            onInvalidToken={handleInvalidToken}
        />
    )
}

/* =========================================================
   RESET PASSWORD PAGE
   ========================================================= */

export default function ResetPasswordPage({
    content: providedContent,
}) {
    const auth = useOptionalAuth()

    const [searchParams, setSearchParams] =
        useSearchParams()

    const content =
        normalizeContent(providedContent)

    /*
     * Retain the initial token in component memory.
     * Do not persist it in browser storage.
     */

    const [initialToken] = useState(
        () => getResetToken(searchParams)
    )

    useResetPasswordSeo(content.seo)

    /*
     * Remove the token from the visible URL.
     *
     * Refreshing the page after removal requires
     * reopening the original password reset link.
     */

    useEffect(() => {
        if (!searchParams.has('token')) {
            return
        }

        const next =
            new URLSearchParams(searchParams)

        next.delete('token')

        setSearchParams(next, {
            replace: true,
            preventScrollReset: true,
        })
    }, [searchParams, setSearchParams])

    return (
        <section className="sue-reset-page sue-v2-auth sue-v2-auth-reset">
            <div className="sue-reset-container">
                <Link
                    to="/"
                    className="sue-reset-home-link"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to home
                </Link>

                <div
                    className={
                        'sue-reset-layout sue-v2-auth-layout' +
                        (
                            !content.showBrandPanel
                                ? ' sue-reset-layout--single sue-v2-auth-single'
                                : ''
                        )
                    }
                >
                    <div className="sue-reset-main sue-v2-auth-main">
                        <div className="sue-reset-card sue-v2-auth-card">
                            <ResetPasswordExperience
                                auth={auth}
                                content={content}
                                initialToken={initialToken}
                            />

                            {content.showSecurityNotice && (
                                <SecurityNotice />
                            )}

                            {content.showSupportLink && (
                                <SupportSection />
                            )}
                        </div>
                    </div>
                    {content.showBrandPanel && (
                        <ResetPasswordBrandPanel
                            content={content.brandPanel}
                        />
                    )}
                </div>

                <p className="sue-reset-footer-note">
                    Books. Wellness. Growth.
                </p>
            </div>
        </section>
    )
}
