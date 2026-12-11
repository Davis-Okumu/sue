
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
    Check,
    CheckCircle2,
    CircleAlert,
    Eye,
    EyeOff,
    Leaf,
    LoaderCircle,
    LockKeyhole,
    Mail,
    Phone,
    ShieldCheck,
    UserRound,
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

import './RegisterPage.css'
import '../account/EditorialCustomer.css'

/* =========================================================
   SUE — CUSTOMER REGISTRATION PAGE
   ========================================================= */

const SERVICE_STATUS = getAuthServiceStatus()

const DEFAULT_CONTENT = {
    eyebrow: 'Join Our Community',

    heading: 'Begin your journey with SUE',

    description:
        'Create your account and discover a space dedicated to reading, wellbeing and personal growth.',

    submitLabel: 'Create Account',

    showBrandPanel: true,

    showPhone: true,

    requirePhone: false,

    showNewsletterConsent: true,

    showPasswordRequirements: true,

    showSecurityNotice: true,

    termsVersion: null,

    privacyPolicyVersion: null,

    brandPanel: {
        eyebrow: 'Books • Wellness • Growth',

        heading:
            'Every meaningful journey begins somewhere.',

        description:
            'Explore thoughtful books, educational wellness resources and opportunities to learn and grow.',

        image: '/images/hero/hero-main.webp',

        imageAlt:
            'A peaceful reading space with books and natural light',

        benefits: [
            'Discover books that inspire you',
            'Explore educational wellness programs',
            'Manage your orders in one place',
            'Stay connected with the SUE community',
        ],
    },

    seo: {
        title: 'Create an Account | SUE',

        description:
            'Create your SUE customer account.',
    },
}

const INITIAL_FORM = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    acceptedTerms: false,
    acceptedPrivacyPolicy: false,
    newsletterConsent: false,
}

const DEFAULT_PASSWORD_POLICY = {
    minLength: 12,
    maxLength: 128,
    requireUppercase: false,
    requireLowercase: false,
    requireNumber: false,
    requireSpecialCharacter: false,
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
   SAFE INTERNAL REDIRECT
   ========================================================= */

function resolveRedirect(location) {
    const from = location.state?.from

    const candidate =
        typeof from === 'string'
            ? from
            : from?.pathname
                ? (
                    from.pathname +
                    (from.search ?? '') +
                    (from.hash ?? '')
                )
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

function getPasswordRequirements(password, policy) {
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
   PHONE NORMALIZATION
   ========================================================= */

function normalizePhone(value) {
    return value
        .trim()
        .replace(/[\s()-]/g, '')
}

function isValidPhone(value) {
    return /^\+?[0-9]{7,15}$/.test(
        normalizePhone(value)
    )
}

/* =========================================================
   FORM VALIDATION
   ========================================================= */

function validateRegistrationForm(
    form,
    policy,
    content
) {
    const errors = {}

    const firstName = form.firstName.trim()

    const lastName = form.lastName.trim()

    const email = form.email.trim()

    const phone = form.phone.trim()

    if (!firstName) {
        errors.firstName =
            'Enter your first name.'
    } else if (firstName.length > 100) {
        errors.firstName =
            'Your first name is too long.'
    }

    if (!lastName) {
        errors.lastName =
            'Enter your last name.'
    } else if (lastName.length > 100) {
        errors.lastName =
            'Your last name is too long.'
    }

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

    if (content.showPhone) {
        if (content.requirePhone && !phone) {
            errors.phone =
                'Enter your phone number.'
        } else if (
            phone &&
            !isValidPhone(phone)
        ) {
            errors.phone =
                'Enter a valid phone number.'
        }
    }

    const requirements =
        getPasswordRequirements(
            form.password,
            policy
        )

    if (!form.password) {
        errors.password =
            'Create a password.'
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
            'Confirm your password.'
    } else if (
        form.password !== form.confirmPassword
    ) {
        errors.confirmPassword =
            'The passwords do not match.'
    }

    if (!form.acceptedTerms) {
        errors.acceptedTerms =
            'You must accept the Terms and Conditions.'
    }

    if (!form.acceptedPrivacyPolicy) {
        errors.acceptedPrivacyPolicy =
            'Please acknowledge the Privacy Policy.'
    }

    return errors
}

/* =========================================================
   API FIELD ERRORS
   ========================================================= */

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

/* =========================================================
   PAGE SEO
   ========================================================= */

function useRegisterSeo(seo) {
    const title = seo.title

    const description = seo.description

    useEffect(() => {
        const previousTitle = document.title

        document.title =
            title || 'Create an Account | SUE'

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
                `sue-register-feedback ` +
                `sue-register-feedback--${type}`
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

function RegisterBrandPanel({ content }) {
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
        <aside className="sue-register-brand sue-v2-auth-brand">
            <div className="sue-v2-auth-photo">
            {showImage && (
                <img
                    className="sue-register-brand-image"
                    src={image}
                    alt={content.imageAlt ?? ''}
                    onError={() =>
                        setFailedImage(image)
                    }
                />
            )}

            </div>

            <div className="sue-register-brand-content sue-v2-auth-brand-copy">
                <div className="sue-register-brand-icon">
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

                <span className="sue-register-brand-eyebrow">
                    {content.eyebrow}
                </span>

                <h2>{content.heading}</h2>

                <p>{content.description}</p>

                {benefits.length > 0 && (
                    <ul className="sue-register-benefits">
                        {benefits.map(
                            (benefit, index) => (
                                <li key={`${index}-${benefit}`}>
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
   REUSABLE FORM FIELD
   ========================================================= */

function FormField({
    name,
    label,
    value,
    onChange,
    error,
    icon: Icon,
    type = 'text',
    placeholder,
    autoComplete,
    inputMode,
    maxLength,
    disabled,
    required = false,
    passwordToggle = false,
    describedBy,
}) {
    const [showPassword, setShowPassword] =
        useState(false)

    const id = `sue-register-${name}`

    const descriptionIds = [
        error ? `${id}-error` : null,
        describedBy,
    ].filter(Boolean).join(' ')

    return (
        <div className="sue-register-field">
            <label htmlFor={id}>
                {label}

                {required && (
                    <span
                        className="sue-register-required"
                        aria-hidden="true"
                    >
                        {' '}*
                    </span>
                )}
            </label>

            <div
                className={
                    'sue-register-input-wrapper' +
                    (error ? ' has-error' : '')
                }
            >
                {Icon && (
                    <Icon
                        size={18}
                        aria-hidden="true"
                    />
                )}

                <input
                    id={id}
                    name={name}
                    type={
                        passwordToggle && showPassword
                            ? 'text'
                            : type
                    }
                    value={value}
                    placeholder={placeholder}
                    autoComplete={autoComplete}
                    inputMode={inputMode}
                    maxLength={maxLength}
                    disabled={disabled}
                    required={required}
                    spellCheck={false}
                    autoCapitalize={
                        type === 'email' ||
                            type === 'password'
                            ? 'none'
                            : undefined
                    }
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

                {passwordToggle && (
                    <button
                        type="button"
                        className="sue-register-password-toggle"
                        disabled={disabled}
                        aria-label={
                            showPassword
                                ? `Hide ${label.toLowerCase()}`
                                : `Show ${label.toLowerCase()}`
                        }
                        onClick={() =>
                            setShowPassword(
                                (current) => !current
                            )
                        }
                    >
                        {showPassword
                            ? <EyeOff size={18} />
                            : <Eye size={18} />
                        }
                    </button>
                )}
            </div>

            {error && (
                <span
                    id={`${id}-error`}
                    className="sue-register-field-error"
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
            id="sue-register-password-requirements"
            className="sue-register-password-requirements"
        >
            <p>Password requirements</p>

            <ul>
                {requirements.map((requirement) => (
                    <li
                        key={requirement.id}
                        className={
                            requirement.met
                                ? 'is-met'
                                : ''
                        }
                    >
                        <span
                            className="sue-register-requirement-icon"
                            aria-hidden="true"
                        >
                            {requirement.met && (
                                <Check size={12} />
                            )}
                        </span>

                        <span>
                            {requirement.label}
                            {' — '}
                            {requirement.met
                                ? 'Met'
                                : 'Not met'
                            }
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    )
}

/* =========================================================
   CONSENT FIELD
   ========================================================= */

function ConsentField({
    name,
    checked,
    onChange,
    error,
    disabled,
    required = false,
    children,
}) {
    const id = `sue-register-${name}`

    return (
        <div className="sue-register-consent-field">
            <div className="sue-register-consent-row">
                <input
                    id={id}
                    name={name}
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    required={required}
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                        error
                            ? `${id}-error`
                            : undefined
                    }
                    onChange={(event) =>
                        onChange(
                            name,
                            event.target.checked
                        )
                    }
                />

                <label htmlFor={id}>
                    {children}
                </label>
            </div>

            {error && (
                <span
                    id={`${id}-error`}
                    className="sue-register-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   REGISTRATION FORM
   ========================================================= */

function RegistrationForm({
    auth,
    content,
    redirectTo,
    onRegistered,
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
        auth?.authAvailable === true &&
        auth?.serviceStatus?.registrationEnabled === true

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
                ? { confirmPassword: undefined }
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
            submittingRef.current
        ) {
            return
        }

        const validationErrors =
            validateRegistrationForm(
                form,
                policy,
                content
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
            auth.clearError()

            const payload = {
                firstName: form.firstName.trim(),

                lastName: form.lastName.trim(),

                email:
                    form.email.trim().toLowerCase(),

                password: form.password,

                confirmPassword:
                    form.confirmPassword,

                acceptedTerms:
                    form.acceptedTerms,

                acceptedPrivacyPolicy:
                    form.acceptedPrivacyPolicy,

                newsletterConsent:
                    content.showNewsletterConsent === true &&
                    form.newsletterConsent === true,
            }

            if (
                content.showPhone &&
                form.phone.trim()
            ) {
                payload.phone =
                    normalizePhone(form.phone)
            }

            if (content.termsVersion) {
                payload.termsVersion =
                    content.termsVersion
            }

            if (content.privacyPolicyVersion) {
                payload.privacyPolicyVersion =
                    content.privacyPolicyVersion
            }

            const result =
                await auth.register(payload)

            if (!mountedRef.current) {
                return
            }

            setForm((current) => ({
                ...current,
                password: '',
                confirmPassword: '',
            }))

            onRegistered({
                ...result,

                verificationEmail:
                    result.verificationEmail ||
                    payload.email,
            })
        } catch (error) {
            if (
                !mountedRef.current ||
                isRequestCancelled(error)
            ) {
                return
            }

            const fieldErrors =
                normalizeFieldErrors(error)

            setErrors(fieldErrors)

            setMessage(
                getAuthErrorMessage(
                    error,
                    'Unable to create your account. Please try again.'
                )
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
            <div className="sue-register-heading">
                <span className="sue-register-eyebrow">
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
                            ? 'Customer registration is unavailable in development preview mode.'
                            : 'Customer registration is currently unavailable.'
                    }
                />
            )}

            <FeedbackMessage message={message} />

            <form
                ref={formRef}
                className="sue-register-form"
                onSubmit={handleSubmit}
                noValidate
                aria-busy={busy}
            >
                <div className="sue-register-form-section">
                    <h2>Personal information</h2>

                    <div className="sue-register-name-grid">
                        <FormField
                            name="firstName"
                            label="First name"
                            value={form.firstName}
                            onChange={updateField}
                            error={errors.firstName}
                            icon={UserRound}
                            placeholder="First name"
                            autoComplete="given-name"
                            maxLength={100}
                            disabled={disabled}
                            required
                        />

                        <FormField
                            name="lastName"
                            label="Last name"
                            value={form.lastName}
                            onChange={updateField}
                            error={errors.lastName}
                            icon={UserRound}
                            placeholder="Last name"
                            autoComplete="family-name"
                            maxLength={100}
                            disabled={disabled}
                            required
                        />
                    </div>

                    <FormField
                        name="email"
                        label="Email address"
                        type="email"
                        value={form.email}
                        onChange={updateField}
                        error={errors.email}
                        icon={Mail}
                        placeholder="Enter your email address"
                        autoComplete="email"
                        maxLength={254}
                        disabled={disabled}
                        required
                    />

                    {content.showPhone && (
                        <FormField
                            name="phone"
                            label={
                                content.requirePhone
                                    ? 'Phone number'
                                    : 'Phone number (optional)'
                            }
                            type="tel"
                            value={form.phone}
                            onChange={updateField}
                            error={errors.phone}
                            icon={Phone}
                            placeholder="+254..."
                            autoComplete="tel"
                            maxLength={25}
                            disabled={disabled}
                            required={content.requirePhone}
                        />
                    )}
                </div>

                <div className="sue-register-form-section">
                    <h2>Account security</h2>

                    <FormField
                        name="password"
                        label="Password"
                        type="password"
                        value={form.password}
                        onChange={updateField}
                        error={errors.password}
                        icon={LockKeyhole}
                        placeholder="Create a password"
                        autoComplete="new-password"
                        maxLength={policy.maxLength}
                        disabled={disabled}
                        passwordToggle
                        required
                        describedBy={
                            content.showPasswordRequirements
                                ? 'sue-register-password-requirements'
                                : undefined
                        }
                    />

                    {content.showPasswordRequirements && (
                        <PasswordRequirements
                            password={form.password}
                            policy={policy}
                        />
                    )}

                    <FormField
                        name="confirmPassword"
                        label="Confirm password"
                        type="password"
                        value={form.confirmPassword}
                        onChange={updateField}
                        error={errors.confirmPassword}
                        icon={LockKeyhole}
                        placeholder="Confirm your password"
                        autoComplete="new-password"
                        maxLength={policy.maxLength}
                        disabled={disabled}
                        passwordToggle
                        required
                    />

                    {form.confirmPassword &&
                        form.password === form.confirmPassword && (
                            <div className="sue-register-password-match">
                                <CheckCircle2
                                    size={15}
                                    aria-hidden="true"
                                />

                                Passwords match
                            </div>
                        )}
                </div>

                <div className="sue-register-consents">
                    <ConsentField
                        name="acceptedTerms"
                        checked={form.acceptedTerms}
                        onChange={updateField}
                        error={errors.acceptedTerms}
                        disabled={disabled}
                        required
                    >
                        I agree to the{' '}

                        <Link
                            to="/terms"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Terms and Conditions
                        </Link>
                        .
                    </ConsentField>

                    <ConsentField
                        name="acceptedPrivacyPolicy"
                        checked={form.acceptedPrivacyPolicy}
                        onChange={updateField}
                        error={errors.acceptedPrivacyPolicy}
                        disabled={disabled}
                        required
                    >
                        I acknowledge the{' '}

                        <Link
                            to="/privacy-policy"
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Privacy Policy
                        </Link>
                        .
                    </ConsentField>

                    {content.showNewsletterConsent && (
                        <ConsentField
                            name="newsletterConsent"
                            checked={form.newsletterConsent}
                            onChange={updateField}
                            disabled={disabled}
                        >
                            I would like to receive occasional
                            book recommendations, educational
                            resources and SUE updates by email.
                            This is optional.
                        </ConsentField>
                    )}
                </div>

                <button
                    type="submit"
                    className="sue-register-submit"
                    disabled={disabled}
                >
                    {isSubmitting ? (
                        <>
                            <LoaderCircle
                                size={20}
                                className="sue-register-spinner"
                                aria-hidden="true"
                            />

                            Creating your account...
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

            <div className="sue-register-login">
                <div className="sue-register-divider">
                    <span />

                    <p>Already have an account?</p>

                    <span />
                </div>

                <Link
                    className="sue-register-login-button"
                    to="/login"
                    state={{
                        from: redirectTo,
                    }}
                >
                    Sign In

                    <ArrowRight
                        size={18}
                        aria-hidden="true"
                    />
                </Link>
            </div>
        </>
    )
}

/* =========================================================
   REGISTRATION COMPLETION
   ========================================================= */

function RegistrationCompletion({
    result,
    redirectTo,
}) {
    const requiresVerification =
        result.requiresEmailVerification === true

    const completed =
        result.authenticated === true ||
        result.registered === true ||
        result.success === true

    return (
        <div className="sue-register-completion">
            <div className="sue-register-completion-icon">
                {requiresVerification
                    ? <Mail size={34} strokeWidth={1.5} />
                    : completed
                        ? <CheckCircle2 size={34} strokeWidth={1.5} />
                        : <CircleAlert size={34} strokeWidth={1.5} />
                }
            </div>

            <span className="sue-register-eyebrow">
                {requiresVerification
                    ? 'Account Verification'
                    : 'Account Registration'
                }
            </span>

            <h1>
                {requiresVerification
                    ? 'Verify your email address'
                    : completed
                        ? 'Your account is ready'
                        : 'Check your registration'
                }
            </h1>

            <p>
                {requiresVerification
                    ? 'Continue to email verification to complete your registration.'
                    : completed
                        ? 'You can now sign in and access your customer account.'
                        : 'Please check your email for further instructions or try signing in.'
                }
            </p>

            {requiresVerification && (
                <strong className="sue-register-verification-email">
                    {result.verificationEmail}
                </strong>
            )}

            <Link
                className="sue-register-submit"
                to="/login"
                state={{
                    from: redirectTo,
                }}
            >
                {requiresVerification
                    ? 'Continue to Verification'
                    : 'Continue to Sign In'
                }

                <ArrowRight
                    size={19}
                    aria-hidden="true"
                />
            </Link>

            <Link
                className="sue-register-home-link"
                to="/"
            >
                <ArrowLeft size={16} />

                Return to home
            </Link>
        </div>
    )
}

/* =========================================================
   SECURITY NOTICE
   ========================================================= */

function SecurityNotice() {
    return (
        <div className="sue-register-security">
            <ShieldCheck
                size={19}
                aria-hidden="true"
            />

            <p>
                We use your account information to
                provide customer services. Newsletter
                subscriptions are optional. Learn more
                in our{' '}

                <Link to="/privacy-policy">
                    Privacy Policy
                </Link>
                .
            </p>
        </div>
    )
}

/* =========================================================
   LOADING STATE
   ========================================================= */

function RegistrationLoading() {
    return (
        <div
            className="sue-register-loading"
            role="status"
        >
            <LoaderCircle
                size={32}
                className="sue-register-spinner"
                aria-hidden="true"
            />

            <p>Checking your session...</p>
        </div>
    )
}

/* =========================================================
   REGISTRATION PAGE
   ========================================================= */

export default function RegisterPage({
    content: providedContent,
}) {
    const auth = useOptionalAuth()

    const location = useLocation()

    const navigate = useNavigate()

    const content =
        normalizeContent(providedContent)

    const redirectTo =
        resolveRedirect(location)

    const [registrationResult, setRegistrationResult] =
        useState(null)

    useRegisterSeo(content.seo)

    function handleRegistered(result) {
        if (result.authenticated === true) {
            navigate(
                redirectTo,
                { replace: true }
            )

            return
        }

        setRegistrationResult(result)
    }

    if (auth?.isAuthenticated) {
        return (
            <Navigate
                to={redirectTo}
                replace
            />
        )
    }

    const pendingVerification =
        auth?.requiresEmailVerification &&
            auth?.verificationEmail
            ? {
                requiresEmailVerification: true,

                verificationEmail:
                    auth.verificationEmail,
            }
            : null

    const completion =
        registrationResult ??
        pendingVerification

    return (
        <section className="sue-register-page sue-v2-auth sue-v2-auth-register">
            <div className="sue-register-container">
                <Link
                    to="/"
                    className="sue-register-home-link"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to home
                </Link>

                <div
                    className={
                        'sue-register-layout sue-v2-auth-layout' +
                        (
                            !content.showBrandPanel
                                ? ' sue-register-layout--single sue-v2-auth-single'
                                : ''
                        )
                    }
                >
                    <div className="sue-register-main sue-v2-auth-main">
                        <div className="sue-register-card sue-v2-auth-card">
                            {auth?.isInitializing ? (
                                <RegistrationLoading />
                            ) : completion ? (
                                <RegistrationCompletion
                                    result={completion}
                                    redirectTo={redirectTo}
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

                                    <RegistrationForm
                                        auth={auth}
                                        content={content}
                                        redirectTo={redirectTo}
                                        onRegistered={
                                            handleRegistered
                                        }
                                    />
                                </>
                            )}

                            {content.showSecurityNotice && (
                                <SecurityNotice />
                            )}
                        </div>
                    </div>
                    {content.showBrandPanel && (
                        <RegisterBrandPanel
                            content={content.brandPanel}
                        />
                    )}
                </div>

                <p className="sue-register-footer-note">
                    Books. Wellness. Growth.
                </p>
            </div>
        </section>
    )
}
