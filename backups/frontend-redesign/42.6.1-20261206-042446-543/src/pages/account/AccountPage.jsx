
import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Link,
    useNavigate,
    useSearchParams,
} from 'react-router-dom'

import {
    ArrowLeft,
    ArrowRight,
    Bell,
    BookOpen,
    CheckCircle2,
    ChevronRight,
    CircleAlert,
    Clock,
    Eye,
    EyeOff,
    KeyRound,
    LayoutDashboard,
    Leaf,
    LoaderCircle,
    LockKeyhole,
    LogOut,
    Mail,
    Monitor,
    RefreshCw,
    ShieldCheck,
    ShoppingBag,
    Smartphone,
    UserRound,
} from 'lucide-react'

import {
    useOptionalAuth,
} from '../../hooks/useAuth.js'

import {
    getAuthErrorMessage,
} from '../../services/auth.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import RecentOrders from '../../components/orders/RecentOrders.jsx'

import './AccountPage.css'
import './EditorialCustomer.css'

/* =========================================================
   SUE — CUSTOMER ACCOUNT DASHBOARD
   ========================================================= */

const DEFAULT_CONTENT = {
    eyebrow: 'Your Personal Space',

    heading: 'My Account',

    description:
        'Manage your personal information, purchases, wellness programs and account preferences.',

    welcomeHeading: 'Welcome to your account',

    welcomeDescription:
        'Discover, read, reflect and grow at your own pace.',

    showOrders: true,

    showPrograms: true,

    showPreferences: true,

    showSecurity: true,

    showSessions: true,

    showEmailVerification: true,

    showSupport: true,

    seo: {
        title: 'My Account | SUE',

        description:
            'Manage your SUE customer account.',
    },
}

const ACCOUNT_NAVIGATION = [
    {
        id: 'overview',
        label: 'Overview',
        icon: LayoutDashboard,
    },
    {
        id: 'profile',
        label: 'My Profile',
        icon: UserRound,
    },
    {
        id: 'orders',
        label: 'My Orders',
        icon: ShoppingBag,
        path: '/account/orders',
        feature: 'showOrders',
    },
    {
        id: 'programs',
        label: 'My Programs',
        icon: Leaf,
        path: '/account/programs',
        feature: 'showPrograms',
    },
    {
        id: 'preferences',
        label: 'Preferences',
        icon: Bell,
        feature: 'showPreferences',
    },
    {
        id: 'security',
        label: 'Security',
        icon: ShieldCheck,
        feature: 'showSecurity',
    },
    {
        id: 'sessions',
        label: 'Active Sessions',
        icon: Monitor,
        feature: 'showSessions',
    },
]

const PREFERENCE_FIELDS = [
    {
        name: 'newsletterSubscribed',
        label: 'SUE Newsletter',
        description:
            'Receive reading recommendations and updates from SUE.',
    },
    {
        name: 'marketingEmails',
        label: 'Promotional Emails',
        description:
            'Receive information about new books, offers and upcoming events.',
    },
    {
        name: 'marketingSms',
        label: 'Promotional SMS',
        description:
            'Receive optional promotional messages by SMS.',
    },
    {
        name: 'orderNotifications',
        label: 'Order Updates',
        description:
            'Receive optional updates about your purchases and deliveries.',
    },
    {
        name: 'programNotifications',
        label: 'Program Updates',
        description:
            'Receive optional reminders about your program registrations.',
    },
]

/* =========================================================
   CONTENT AND NAVIGATION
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

        seo: {
            ...DEFAULT_CONTENT.seo,
            ...source.seo,
        },
    }
}

function getNavigation(content) {
    return ACCOUNT_NAVIGATION.filter(
        (item) =>
            !item.feature ||
            content[item.feature] !== false
    )
}

function getActiveSection(value, navigation) {
    const available = navigation.some(
        (item) =>
            item.id === value &&
            !item.path
    )

    return available
        ? value
        : 'overview'
}

/* =========================================================
   CUSTOMER HELPERS
   ========================================================= */

function getCustomerName(customer) {
    return (
        customer?.fullName ||
        customer?.name ||
        [
            customer?.firstName,
            customer?.lastName,
        ].filter(Boolean).join(' ') ||
        'Customer'
    )
}

function getCustomerInitials(customer) {
    return getCustomerName(customer)
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) =>
            part.charAt(0).toUpperCase()
        )
        .join('') || 'C'
}

function getProfileForm(customer) {
    return {
        firstName: customer?.firstName ?? '',
        lastName: customer?.lastName ?? '',
        phone: customer?.phone ?? '',
    }
}

function formatAccountDate(value) {
    if (!value) {
        return 'Not available'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return 'Not available'
    }

    return new Intl.DateTimeFormat(
        'en-KE',
        {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        }
    ).format(date)
}

function formatSessionDate(value) {
    if (!value) {
        return 'Not available'
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
        return 'Not available'
    }

    return new Intl.DateTimeFormat(
        'en-KE',
        {
            dateStyle: 'medium',
            timeStyle: 'short',
        }
    ).format(date)
}

/* =========================================================
   PAGE METADATA
   ========================================================= */

function useAccountSeo(seo) {
    const title = seo.title

    const description = seo.description

    useEffect(() => {
        const previousTitle = document.title

        document.title =
            title || 'My Account | SUE'

        const definitions = [
            {
                name: 'description',
                content: description || '',
            },
            {
                name: 'robots',
                content: 'noindex, nofollow',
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
   SHARED ACCOUNT ACTION HOOK
   ========================================================= */

function useAccountAction(auth) {
    const [busy, setBusy] =
        useState(false)

    const [error, setError] =
        useState('')

    const [success, setSuccess] =
        useState('')

    const mountedRef = useRef(false)

    const busyRef = useRef(false)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    function clearFeedback() {
        setError('')
        setSuccess('')
    }

    async function run(
        action,
        {
            successMessage = '',
            errorMessage =
            'Unable to complete your request.',
        } = {}
    ) {
        if (
            busyRef.current ||
            auth?.isSubmitting
        ) {
            return {
                ok: false,
                skipped: true,
            }
        }

        busyRef.current = true

        setBusy(true)

        clearFeedback()

        try {
            auth?.clearError?.()

            const result = await action()

            if (mountedRef.current) {
                setSuccess(successMessage)
            }

            return {
                ok: true,
                result,
            }
        } catch (requestError) {
            if (
                mountedRef.current &&
                !isRequestCancelled(requestError)
            ) {
                setError(
                    getAuthErrorMessage(
                        requestError,
                        errorMessage
                    )
                )
            }

            return {
                ok: false,
                error: requestError,
            }
        } finally {
            busyRef.current = false

            if (mountedRef.current) {
                setBusy(false)
            }
        }
    }

    return {
        busy,
        error,
        success,
        run,
        clearFeedback,
    }
}

/* =========================================================
   SHARED FEEDBACK
   ========================================================= */

function AccountFeedback({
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
                `sue-account-feedback ` +
                `sue-account-feedback--${type}`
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

function ActionFeedback({ action }) {
    return (
        <>
            <AccountFeedback
                message={action.error}
            />

            <AccountFeedback
                message={action.success}
                type="success"
            />
        </>
    )
}

/* =========================================================
   SHARED BUTTON
   ========================================================= */

function AccountButton({
    children,
    icon: Icon,
    busy = false,
    disabled = false,
    variant = 'primary',
    type = 'button',
    onClick,
}) {
    return (
        <button
            type={type}
            className={
                `sue-account-button ` +
                `sue-account-button--${variant}`
            }
            disabled={disabled || busy}
            onClick={onClick}
        >
            {busy ? (
                <LoaderCircle
                    size={18}
                    className="sue-account-spinner"
                    aria-hidden="true"
                />
            ) : Icon ? (
                <Icon
                    size={18}
                    aria-hidden="true"
                />
            ) : null}

            {children}
        </button>
    )
}

/* =========================================================
   SHARED PANEL
   ========================================================= */

function AccountPanel({
    title,
    description,
    icon: Icon,
    children,
}) {
    return (
        <section className="sue-account-panel">
            <header className="sue-account-panel-header">
                {Icon && (
                    <div className="sue-account-panel-icon">
                        <Icon
                            size={23}
                            strokeWidth={1.6}
                            aria-hidden="true"
                        />
                    </div>
                )}

                <div>
                    <h2>{title}</h2>

                    {description && (
                        <p>{description}</p>
                    )}
                </div>
            </header>

            <div className="sue-account-panel-body">
                {children}
            </div>
        </section>
    )
}

/* =========================================================
   CONFIRMATION DIALOG
   ========================================================= */

function ConfirmationDialog({
    open,
    title,
    description,
    confirmLabel = 'Confirm',
    busy = false,
    onConfirm,
    onClose,
}) {
    const dialogRef = useRef(null)

    useEffect(() => {
        const dialog = dialogRef.current

        if (!dialog) {
            return
        }

        if (open && !dialog.open) {
            dialog.showModal()
        } else if (!open && dialog.open) {
            dialog.close()
        }
    }, [open])

    return (
        <dialog
            ref={dialogRef}
            className="sue-account-dialog"
            aria-labelledby="sue-account-dialog-title"
            onCancel={(event) => {
                event.preventDefault()

                if (!busy) {
                    onClose()
                }
            }}
        >
            <div className="sue-account-dialog-content">
                <div className="sue-account-panel-icon">
                    <CircleAlert
                        size={25}
                        aria-hidden="true"
                    />
                </div>

                <h2 id="sue-account-dialog-title">
                    {title}
                </h2>

                <p>{description}</p>

                <div className="sue-account-form-actions">
                    <AccountButton
                        variant="secondary"
                        disabled={busy}
                        onClick={onClose}
                    >
                        Cancel
                    </AccountButton>

                    <AccountButton
                        variant="danger"
                        busy={busy}
                        onClick={onConfirm}
                    >
                        {confirmLabel}
                    </AccountButton>
                </div>
            </div>
        </dialog>
    )
}

/* =========================================================
   ACCOUNT SIDEBAR
   ========================================================= */

function AccountSidebar({
    customer,
    navigation,
    activeSection,
    busy,
    onSectionChange,
    onLogout,
}) {
    return (
        <aside className="sue-account-sidebar">
            <div className="sue-account-identity">
                <div
                    className="sue-account-avatar"
                    aria-hidden="true"
                >
                    {getCustomerInitials(customer)}
                </div>

                <h2>
                    {getCustomerName(customer)}
                </h2>

                <p>{customer.email}</p>
            </div>

            <details open className="sue-v2-account-navigation">
                <summary>Account menu</summary>
            <nav
                className="sue-account-navigation"
                aria-label="Customer account navigation"
            >
                {navigation.map((item) => {
                    const Icon = item.icon

                    const active =
                        activeSection === item.id

                    const className =
                        'sue-account-nav-item' +
                        (active ? ' is-active' : '')

                    const body = (
                        <>
                            <Icon
                                size={19}
                                strokeWidth={1.7}
                                aria-hidden="true"
                            />

                            <span>{item.label}</span>

                            <ChevronRight
                                size={15}
                                className="sue-account-nav-chevron"
                                aria-hidden="true"
                            />
                        </>
                    )

                    return item.path ? (
                        <Link
                            key={item.id}
                            to={item.path}
                            className={className}
                        >
                            {body}
                        </Link>
                    ) : (
                        <button
                            key={item.id}
                            type="button"
                            className={className}
                            aria-current={
                                active
                                    ? 'page'
                                    : undefined
                            }
                            onClick={() =>
                                onSectionChange(
                                    item.id
                                )
                            }
                        >
                            {body}
                        </button>
                    )
                })}
            </nav>
            </details>

            <div className="sue-account-sidebar-footer">
                <button
                    type="button"
                    className={
                        'sue-account-nav-item ' +
                        'sue-account-nav-item--logout'
                    }
                    disabled={busy}
                    onClick={onLogout}
                >
                    <LogOut
                        size={19}
                        aria-hidden="true"
                    />

                    <span>Sign Out</span>
                </button>
            </div>
        </aside>
    )
}

/* =========================================================
   ACCOUNT INFORMATION ROW
   ========================================================= */

function InformationRow({
    label,
    children,
}) {
    return (
        <div className="sue-account-information-row">
            <dt>{label}</dt>

            <dd>{children}</dd>
        </div>
    )
}

function VerificationStatus({ verified }) {
    return (
        <span
            className={
                'sue-account-status ' +
                (
                    verified
                        ? 'sue-account-status--verified'
                        : 'sue-account-status--pending'
                )
            }
        >
            {verified ? (
                <CheckCircle2
                    size={15}
                    aria-hidden="true"
                />
            ) : (
                <Clock
                    size={15}
                    aria-hidden="true"
                />
            )}

            {verified
                ? 'Verified'
                : 'Not verified'}
        </span>
    )
}

/* =========================================================
   OVERVIEW SECTION
   ========================================================= */

function AccountOverview({
    auth,
    customer,
    content,
    onSectionChange,
}) {
    const cards = [
        {
            id: 'orders',
            title: 'My Orders',
            description:
                'View your purchases and track order updates.',
            icon: ShoppingBag,
            path: '/account/orders',
            enabled: content.showOrders,
        },
        {
            id: 'programs',
            title: 'My Programs',
            description:
                'Manage your wellness program registrations.',
            icon: Leaf,
            path: '/account/programs',
            enabled: content.showPrograms,
        },
        {
            id: 'profile',
            title: 'My Profile',
            description:
                'Manage your personal and contact information.',
            icon: UserRound,
            enabled: true,
        },
        {
            id: 'security',
            title: 'Account Security',
            description:
                'Manage your password and account protection.',
            icon: ShieldCheck,
            enabled: content.showSecurity,
        },
        {
            id: 'preferences',
            title: 'Preferences',
            description:
                'Choose the communications you receive.',
            icon: Bell,
            enabled: content.showPreferences,
        },
        {
            id: 'sessions',
            title: 'Active Sessions',
            description:
                'Review devices signed into your account.',
            icon: Monitor,
            enabled: content.showSessions,
        },
    ].filter((card) => card.enabled !== false)

    return (
        <>
            <section className="sue-account-welcome">
                <div className="sue-account-welcome-content">
                    <span>
                        {content.eyebrow}
                    </span>

                    <h2>
                        {customer.firstName
                            ? `Welcome, ${customer.firstName}`
                            : content.welcomeHeading}
                    </h2>

                    <p>
                        {content.welcomeDescription}
                    </p>

                    <Link
                        to="/books"
                        className="sue-account-welcome-link"
                    >
                        Explore Our Books

                        <ArrowRight
                            size={17}
                            aria-hidden="true"
                        />
                    </Link>
                </div>

                <div className="sue-v2-account-welcome-photo" aria-hidden="true" />
            </section>

            {content.showEmailVerification &&
                !auth.isEmailVerified && (
                    <div className="sue-account-verification-notice">
                        <Mail
                            size={24}
                            aria-hidden="true"
                        />

                        <div>
                            <strong>
                                Verify your email address
                            </strong>

                            <p>
                                Confirm your email address
                                to help protect your account.
                            </p>
                        </div>

                        {content.showSecurity && (
                            <AccountButton
                                variant="secondary"
                                onClick={() =>
                                    onSectionChange(
                                        'security'
                                    )
                                }
                            >
                                Manage
                            </AccountButton>
                        )}
                    </div>
                )}

            <section className="sue-v2-account-destinations" aria-label="Account shortcuts">
                <div className="sue-v2-customer-section-heading">
                    <span>YOUR ACCOUNT</span>
                    <h2>Manage your experience</h2>
                </div>
            <div className="sue-account-quick-grid">
                {cards.map((card) => {
                    const Icon = card.icon

                    const body = (
                        <>
                            <div className="sue-account-quick-icon">
                                <Icon
                                    size={25}
                                    strokeWidth={1.6}
                                    aria-hidden="true"
                                />
                            </div>

                            <h3>{card.title}</h3>

                            <p>{card.description}</p>

                            <span className="sue-account-quick-link">
                                Manage

                                <ArrowRight
                                    size={16}
                                    aria-hidden="true"
                                />
                            </span>
                        </>
                    )

                    return card.path ? (
                        <Link
                            key={card.id}
                            to={card.path}
                            className="sue-account-quick-card"
                        >
                            {body}
                        </Link>
                    ) : (
                        <button
                            key={card.id}
                            type="button"
                            className="sue-account-quick-card"
                            onClick={() =>
                                onSectionChange(
                                    card.id
                                )
                            }
                        >
                            {body}
                        </button>
                    )
                })}
            </div>

            </section>

            {content.showOrders !== false && (
                <RecentOrders
                    limit={3}
                    enabled={true}
                    content={content.recentOrders}
                />
            )}

            <AccountPanel
                title="Account Information"
                description="Your current account details."
                icon={UserRound}
            >
                <dl className="sue-account-information">
                    <InformationRow label="Full name">
                        {getCustomerName(customer)}
                    </InformationRow>

                    <InformationRow label="Email address">
                        {customer.email}
                    </InformationRow>

                    <InformationRow label="Email verification">
                        <VerificationStatus
                            verified={
                                auth.isEmailVerified
                            }
                        />
                    </InformationRow>

                    <InformationRow label="Phone number">
                        {customer.phone || 'Not provided'}
                    </InformationRow>

                    <InformationRow label="Member since">
                        {formatAccountDate(
                            customer.createdAt
                        )}
                    </InformationRow>

                    <InformationRow label="Account status">
                        <span className="sue-account-capitalize">
                            {customer.status ||
                                'Not available'}
                        </span>
                    </InformationRow>
                </dl>

                <div className="sue-account-form-actions">
                    <AccountButton
                        variant="secondary"
                        icon={UserRound}
                        onClick={() =>
                            onSectionChange('profile')
                        }
                    >
                        Edit Profile
                    </AccountButton>
                </div>
            </AccountPanel>
        </>
    )
}

/* =========================================================
   PROFILE FIELD
   ========================================================= */

function ProfileField({
    name,
    label,
    value,
    type = 'text',
    autoComplete,
    disabled,
    readOnly,
    required,
    maxLength,
    error,
    onChange,
}) {
    const id = `sue-account-${name}`

    return (
        <div className="sue-account-field">
            <label htmlFor={id}>
                {label}

                {required && (
                    <span aria-hidden="true">
                        {' *'}
                    </span>
                )}
            </label>

            <input
                id={id}
                name={name}
                type={type}
                value={value}
                autoComplete={autoComplete}
                disabled={disabled}
                readOnly={readOnly}
                required={required}
                maxLength={maxLength}
                aria-invalid={Boolean(error)}
                aria-describedby={
                    error
                        ? `${id}-error`
                        : undefined
                }
                onChange={(event) =>
                    onChange?.(
                        name,
                        event.target.value
                    )
                }
            />

            {error && (
                <span
                    id={`${id}-error`}
                    className="sue-account-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   PROFILE VALIDATION
   ========================================================= */

function validateProfile(form) {
    const errors = {}

    if (!form.firstName.trim()) {
        errors.firstName =
            'Enter your first name.'
    }

    if (!form.lastName.trim()) {
        errors.lastName =
            'Enter your last name.'
    }

    if (
        form.firstName.length > 100
    ) {
        errors.firstName =
            'First name must not exceed 100 characters.'
    }

    if (
        form.lastName.length > 100
    ) {
        errors.lastName =
            'Last name must not exceed 100 characters.'
    }

    const phone = form.phone.trim()

    if (
        phone &&
        (
            !/^\+?[\d\s().-]+$/.test(phone) ||
            phone.replace(/\D/g, '').length < 7 ||
            phone.replace(/\D/g, '').length > 15
        )
    ) {
        errors.phone =
            'Enter a valid phone number.'
    }

    return errors
}

/* =========================================================
   PROFILE SECTION
   ========================================================= */

function ProfileSection({
    auth,
    customer,
}) {
    const [form, setForm] =
        useState(() =>
            getProfileForm(customer)
        )

    const [errors, setErrors] =
        useState({})

    const action = useAccountAction(auth)

    const busy =
        action.busy ||
        auth.isSubmitting

    const original =
        getProfileForm(customer)

    const changed =
        Object.keys(original).some(
            (key) =>
                original[key] !== form[key]
        )

    function updateField(name, value) {
        setForm((current) => ({
            ...current,
            [name]: value,
        }))

        setErrors((current) => ({
            ...current,
            [name]: undefined,
        }))

        action.clearFeedback()
    }

    function resetForm() {
        setForm(
            getProfileForm(customer)
        )

        setErrors({})

        action.clearFeedback()
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (busy || !changed) {
            return
        }

        const validationErrors =
            validateProfile(form)

        setErrors(validationErrors)

        if (
            Object.keys(validationErrors).length
        ) {
            return
        }

        const payload = {
            firstName:
                form.firstName.trim(),

            lastName:
                form.lastName.trim(),

            phone:
                form.phone.trim(),
        }

        const response = await action.run(
            () => auth.updateProfile(payload),
            {
                successMessage:
                    'Your profile has been updated.',

                errorMessage:
                    'Unable to update your profile.',
            }
        )

        if (response.ok) {
            setForm(payload)
        }
    }

    return (
        <AccountPanel
            title="Personal Information"
            description="Manage your name and contact details."
            icon={UserRound}
        >
            <ActionFeedback action={action} />

            <form
                className="sue-account-form"
                onSubmit={handleSubmit}
                noValidate
                aria-busy={busy}
            >
                <div className="sue-account-form-grid">
                    <ProfileField
                        name="firstName"
                        label="First name"
                        value={form.firstName}
                        autoComplete="given-name"
                        maxLength={100}
                        required
                        disabled={busy}
                        error={errors.firstName}
                        onChange={updateField}
                    />

                    <ProfileField
                        name="lastName"
                        label="Last name"
                        value={form.lastName}
                        autoComplete="family-name"
                        maxLength={100}
                        required
                        disabled={busy}
                        error={errors.lastName}
                        onChange={updateField}
                    />

                    <ProfileField
                        name="email"
                        label="Email address"
                        value={customer.email ?? ''}
                        type="email"
                        autoComplete="email"
                        readOnly
                    />

                    <ProfileField
                        name="phone"
                        label="Phone number"
                        value={form.phone}
                        type="tel"
                        autoComplete="tel"
                        maxLength={32}
                        disabled={busy}
                        error={errors.phone}
                        onChange={updateField}
                    />
                </div>

                <div className="sue-account-inline-notice">
                    <Mail
                        size={19}
                        aria-hidden="true"
                    />

                    <p>
                        Your email address is used for
                        account identification. Contact
                        support if you need to change it.
                    </p>
                </div>

                <div className="sue-account-form-actions">
                    <AccountButton
                        variant="secondary"
                        disabled={busy || !changed}
                        onClick={resetForm}
                    >
                        Discard Changes
                    </AccountButton>

                    <AccountButton
                        type="submit"
                        busy={action.busy}
                        disabled={
                            auth.isSubmitting ||
                            !changed
                        }
                    >
                        Save Changes
                    </AccountButton>
                </div>
            </form>
        </AccountPanel>
    )
}

/* =========================================================
   PREFERENCES SECTION
   ========================================================= */

function PreferencesSection({ auth }) {
    const preferences = auth.preferences

    const [form, setForm] =
        useState(() =>
            Object.fromEntries(
                PREFERENCE_FIELDS.map(
                    ({ name }) => [
                        name,
                        preferences?.[name] === true,
                    ]
                )
            )
        )

    const action = useAccountAction(auth)

    const busy =
        action.busy ||
        auth.isSubmitting

    const changed =
        PREFERENCE_FIELDS.some(
            ({ name }) =>
                form[name] !==
                (preferences?.[name] === true)
        )

    function updatePreference(name, checked) {
        setForm((current) => ({
            ...current,
            [name]: checked,
        }))

        action.clearFeedback()
    }

    function resetPreferences() {
        setForm(
            Object.fromEntries(
                PREFERENCE_FIELDS.map(
                    ({ name }) => [
                        name,
                        preferences?.[name] === true,
                    ]
                )
            )
        )

        action.clearFeedback()
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            busy ||
            !changed ||
            !preferences
        ) {
            return
        }

        await action.run(
            () =>
                auth.updatePreferences({
                    ...form,
                }),
            {
                successMessage:
                    'Your communication preferences have been updated.',

                errorMessage:
                    'Unable to update your preferences.',
            }
        )
    }

    if (!preferences) {
        return (
            <AccountPanel
                title="Communication Preferences"
                icon={Bell}
            >
                <ActionFeedback action={action} />

                <p className="sue-account-muted">
                    Your preferences have not been loaded.
                </p>

                <AccountButton
                    icon={RefreshCw}
                    busy={action.busy}
                    disabled={auth.isSubmitting}
                    onClick={() =>
                        action.run(
                            () =>
                                auth.refreshPreferences()
                        )
                    }
                >
                    Load Preferences
                </AccountButton>
            </AccountPanel>
        )
    }

    return (
        <AccountPanel
            title="Communication Preferences"
            description="Choose which optional communications you would like to receive."
            icon={Bell}
        >
            <ActionFeedback action={action} />

            <form
                onSubmit={handleSubmit}
                aria-busy={busy}
            >
                <div className="sue-account-preference-list">
                    {PREFERENCE_FIELDS.map((field) => (
                        <label
                            key={field.name}
                            className="sue-account-preference"
                        >
                            <span className="sue-account-preference-copy">
                                <strong>
                                    {field.label}
                                </strong>

                                <span>
                                    {field.description}
                                </span>
                            </span>

                            <span className="sue-account-switch">
                                <input
                                    type="checkbox"
                                    role="switch"
                                    checked={
                                        form[field.name]
                                    }
                                    disabled={busy}
                                    onChange={(event) =>
                                        updatePreference(
                                            field.name,
                                            event.target.checked
                                        )
                                    }
                                />

                                <span
                                    className="sue-account-switch-track"
                                    aria-hidden="true"
                                />
                            </span>
                        </label>
                    ))}
                </div>

                <div className="sue-account-inline-notice">
                    <ShieldCheck
                        size={19}
                        aria-hidden="true"
                    />

                    <p>
                        Essential security and transactional
                        messages may still be sent when
                        necessary, regardless of your
                        optional communication preferences.
                    </p>
                </div>

                <div className="sue-account-form-actions">
                    <AccountButton
                        variant="secondary"
                        disabled={busy || !changed}
                        onClick={resetPreferences}
                    >
                        Discard Changes
                    </AccountButton>

                    <AccountButton
                        type="submit"
                        busy={action.busy}
                        disabled={
                            auth.isSubmitting ||
                            !changed
                        }
                    >
                        Save Preferences
                    </AccountButton>
                </div>
            </form>
        </AccountPanel>
    )
}

/* =========================================================
   PASSWORD FIELD
   ========================================================= */

function AccountPasswordField({
    name,
    label,
    value,
    autoComplete,
    disabled,
    maxLength = 128,
    error,
    onChange,
}) {
    const [visible, setVisible] =
        useState(false)

    const id = `sue-account-${name}`

    return (
        <div className="sue-account-field">
            <label htmlFor={id}>
                {label}
            </label>

            <div
                className={
                    'sue-account-password-wrapper' +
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
                    autoComplete={autoComplete}
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={disabled}
                    maxLength={maxLength}
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                        error
                            ? `${id}-error`
                            : undefined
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
                    className="sue-account-password-toggle"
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
                        : <Eye size={18} />}
                </button>
            </div>

            {error && (
                <span
                    id={`${id}-error`}
                    className="sue-account-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   PASSWORD VALIDATION
   ========================================================= */

const INITIAL_PASSWORD_FORM = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
}

function getPasswordPolicy(auth) {
    const policy =
        auth.passwordPolicy ?? {}

    const minimum = Number(
        policy.minLength ?? 12
    )

    const maximum = Number(
        policy.maxLength ?? 128
    )

    const minLength =
        Number.isInteger(minimum) &&
            minimum >= 8 &&
            minimum <= 128
            ? minimum
            : 12

    const maxLength =
        Number.isInteger(maximum) &&
            maximum >= minLength &&
            maximum <= 1024
            ? maximum
            : Math.max(minLength, 128)

    return {
        ...policy,
        minLength,
        maxLength,
    }
}

function validatePasswordChange(form, policy) {
    const errors = {}

    if (!form.currentPassword) {
        errors.currentPassword =
            'Enter your current password.'
    }

    if (
        form.newPassword.length <
        policy.minLength
    ) {
        errors.newPassword =
            `Use at least ${policy.minLength} characters.`
    } else if (
        form.newPassword.length >
        policy.maxLength
    ) {
        errors.newPassword =
            `Use no more than ${policy.maxLength} characters.`
    } else if (
        form.newPassword ===
        form.currentPassword
    ) {
        errors.newPassword =
            'Choose a different password.'
    } else if (
        policy.requireUppercase &&
        !/[A-Z]/.test(form.newPassword)
    ) {
        errors.newPassword =
            'Include an uppercase letter.'
    } else if (
        policy.requireLowercase &&
        !/[a-z]/.test(form.newPassword)
    ) {
        errors.newPassword =
            'Include a lowercase letter.'
    } else if (
        (policy.requireNumber ||
            policy.requireDigit) &&
        !/\d/.test(form.newPassword)
    ) {
        errors.newPassword =
            'Include a number.'
    } else if (
        (
            policy.requireSpecialCharacter ||
            policy.requireSpecial ||
            policy.requireSymbol
        ) &&
        !/[^a-zA-Z0-9\s]/.test(
            form.newPassword
        )
    ) {
        errors.newPassword =
            'Include a special character.'
    }

    if (!form.confirmPassword) {
        errors.confirmPassword =
            'Confirm your new password.'
    } else if (
        form.newPassword !==
        form.confirmPassword
    ) {
        errors.confirmPassword =
            'The passwords do not match.'
    }

    return errors
}

/* =========================================================
   CHANGE PASSWORD SECTION
   ========================================================= */

function ChangePasswordSection({ auth }) {
    const [form, setForm] =
        useState(INITIAL_PASSWORD_FORM)

    const [errors, setErrors] =
        useState({})

    const action = useAccountAction(auth)

    const policy = getPasswordPolicy(auth)

    const busy =
        action.busy ||
        auth.isSubmitting

    function updateField(name, value) {
        setForm((current) => ({
            ...current,
            [name]: value,
        }))

        setErrors((current) => ({
            ...current,
            [name]: undefined,
        }))

        action.clearFeedback()
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (busy) {
            return
        }

        const validationErrors =
            validatePasswordChange(
                form,
                policy
            )

        setErrors(validationErrors)

        if (
            Object.keys(validationErrors).length
        ) {
            return
        }

        const response = await action.run(
            () =>
                auth.changePassword({
                    currentPassword:
                        form.currentPassword,

                    newPassword:
                        form.newPassword,

                    confirmPassword:
                        form.confirmPassword,
                }),
            {
                successMessage:
                    'Your password has been updated.',

                errorMessage:
                    'Unable to change your password.',
            }
        )

        if (response.ok) {
            setForm(INITIAL_PASSWORD_FORM)

            setErrors({})
        }
    }

    return (
        <AccountPanel
            title="Change Password"
            description="Choose a strong, unique password for your account."
            icon={KeyRound}
        >
            <ActionFeedback action={action} />

            <form
                className="sue-account-form"
                onSubmit={handleSubmit}
                noValidate
                aria-busy={busy}
            >
                <AccountPasswordField
                    name="currentPassword"
                    label="Current password"
                    value={form.currentPassword}
                    autoComplete="current-password"
                    disabled={busy}
                    maxLength={1024}
                    error={errors.currentPassword}
                    onChange={updateField}
                />

                <AccountPasswordField
                    name="newPassword"
                    label="New password"
                    value={form.newPassword}
                    autoComplete="new-password"
                    disabled={busy}
                    maxLength={policy.maxLength}
                    error={errors.newPassword}
                    onChange={updateField}
                />

                <p className="sue-account-field-hint">
                    Use between {policy.minLength} and{' '}
                    {policy.maxLength} characters.
                </p>

                <AccountPasswordField
                    name="confirmPassword"
                    label="Confirm new password"
                    value={form.confirmPassword}
                    autoComplete="new-password"
                    disabled={busy}
                    maxLength={policy.maxLength}
                    error={errors.confirmPassword}
                    onChange={updateField}
                />

                <div className="sue-account-form-actions">
                    <AccountButton
                        type="submit"
                        icon={KeyRound}
                        busy={action.busy}
                        disabled={auth.isSubmitting}
                    >
                        Update Password
                    </AccountButton>
                </div>
            </form>
        </AccountPanel>
    )
}

/* =========================================================
   EMAIL VERIFICATION SECTION
   ========================================================= */

function EmailVerificationSection({
    auth,
    customer,
}) {
    const [code, setCode] =
        useState('')

    const [codeError, setCodeError] =
        useState('')

    const [remainingSeconds, setRemainingSeconds] =
        useState(0)

    const [deadline, setDeadline] =
        useState(0)

    const deadlineRef = useRef(0)

    const action = useAccountAction(auth)

    const busy =
        action.busy ||
        auth.isSubmitting

    const enabled =
        auth.serviceStatus
            ?.emailVerificationEnabled === true

    useEffect(() => {
        if (!deadline) {
            return undefined
        }

        const timer = window.setInterval(() => {
            const remaining = Math.max(
                0,
                Math.ceil(
                    (deadline - Date.now()) / 1000
                )
            )

            setRemainingSeconds(remaining)

            if (remaining === 0) {
                window.clearInterval(timer)
            }
        }, 1000)

        return () => {
            window.clearInterval(timer)
        }
    }, [deadline])

    async function sendCode() {
        if (
            busy ||
            !enabled ||
            Date.now() < deadlineRef.current
        ) {
            return
        }

        const response = await action.run(
            () =>
                auth.resendVerificationCode(
                    customer.email
                ),
            {
                successMessage:
                    'If eligible, a verification code will be sent to your email.',

                errorMessage:
                    'Unable to send the verification code.',
            }
        )

        if (
            response.ok ||
            Number(response.error?.status) === 429
        ) {
            const retryAfter = Number(
                response.result?.retryAfterSeconds ??
                response.error?.details?.retryAfterSeconds ??
                60
            )

            const seconds =
                Number.isFinite(retryAfter)
                    ? Math.max(
                        60,
                        Math.ceil(retryAfter)
                    )
                    : 60

            const nextDeadline =
                Date.now() + seconds * 1000

            deadlineRef.current = nextDeadline

            setDeadline(nextDeadline)

            setRemainingSeconds(seconds)
        }
    }

    async function verifyCode(event) {
        event.preventDefault()

        if (busy || !enabled) {
            return
        }

        if (!/^\d{6}$/.test(code)) {
            setCodeError(
                'Enter the six-digit verification code.'
            )

            return
        }

        setCodeError('')

        const response = await action.run(
            () =>
                auth.verifyEmail({
                    email: customer.email,
                    code,
                }),
            {
                errorMessage:
                    'Unable to verify your email address.',
            }
        )

        if (response.ok) {
            setCode('')
        }
    }

    return (
        <AccountPanel
            title="Email Verification"
            description="Confirm ownership of your email address."
            icon={Mail}
        >
            <ActionFeedback action={action} />

            <dl className="sue-account-information">
                <InformationRow label="Email address">
                    {customer.email}
                </InformationRow>

                <InformationRow label="Verification status">
                    <VerificationStatus
                        verified={
                            auth.isEmailVerified
                        }
                    />
                </InformationRow>
            </dl>

            {auth.isEmailVerified ? (
                <div className="sue-account-inline-notice">
                    <CheckCircle2
                        size={20}
                        aria-hidden="true"
                    />

                    <p>
                        Your email address has been verified.
                    </p>
                </div>
            ) : !enabled ? (
                <AccountFeedback
                    type="info"
                    message="Email verification is currently unavailable."
                />
            ) : (
                <form
                    className="sue-account-form"
                    onSubmit={verifyCode}
                    noValidate
                >
                    <AccountButton
                        variant="secondary"
                        icon={Mail}
                        disabled={
                            busy ||
                            remainingSeconds > 0
                        }
                        onClick={sendCode}
                    >
                        {remainingSeconds > 0
                            ? `Resend in ${remainingSeconds}s`
                            : 'Send Verification Code'}
                    </AccountButton>

                    <div className="sue-account-field">
                        <label htmlFor="sue-account-verification-code">
                            Verification code
                        </label>

                        <input
                            id="sue-account-verification-code"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={6}
                            value={code}
                            disabled={busy}
                            placeholder="Enter six-digit code"
                            aria-invalid={
                                Boolean(codeError)
                            }
                            aria-describedby={
                                codeError
                                    ? 'sue-account-code-error'
                                    : undefined
                            }
                            onChange={(event) => {
                                setCode(
                                    event.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 6)
                                )

                                setCodeError('')
                            }}
                        />

                        {codeError && (
                            <span
                                id="sue-account-code-error"
                                className="sue-account-field-error"
                            >
                                {codeError}
                            </span>
                        )}
                    </div>

                    <AccountButton
                        type="submit"
                        busy={action.busy}
                        disabled={
                            auth.isSubmitting ||
                            code.length !== 6
                        }
                    >
                        Verify Email Address
                    </AccountButton>
                </form>
            )}
        </AccountPanel>
    )
}

/* =========================================================
   SECURITY SECTION
   ========================================================= */

function SecuritySection({
    auth,
    customer,
    content,
    onSectionChange,
}) {
    return (
        <>
            {content.showEmailVerification && (
                <EmailVerificationSection
                    auth={auth}
                    customer={customer}
                />
            )}

            <ChangePasswordSection auth={auth} />

            {content.showSessions && (
                <AccountPanel
                    title="Devices and Sessions"
                    description="Review and manage devices that have access to your account."
                    icon={Monitor}
                >
                    <p className="sue-account-muted">
                        Review your active sessions and
                        sign out devices you no longer use.
                    </p>

                    <AccountButton
                        variant="secondary"
                        icon={Monitor}
                        onClick={() =>
                            onSectionChange('sessions')
                        }
                    >
                        Manage Active Sessions
                    </AccountButton>
                </AccountPanel>
            )}
        </>
    )
}

/* =========================================================
   SESSION HELPERS
   ========================================================= */

function normalizeSessions(response) {
    const source =
        Array.isArray(response)
            ? response
            : response?.sessions ??
            response?.items

    if (!Array.isArray(source)) {
        throw new Error(
            'Invalid session response.'
        )
    }

    return source.filter(
        (session) =>
            session &&
            typeof session === 'object' &&
            session.id !== undefined &&
            session.id !== null
    )
}

function getSessionName(session) {
    return (
        session.device ||
        [
            session.browser,
            session.operatingSystem,
        ].filter(Boolean).join(' · ') ||
        'Unknown device'
    )
}

function isMobileSession(session) {
    return /android|iphone|ipad|mobile/i.test(
        [
            session.device,
            session.operatingSystem,
        ].filter(Boolean).join(' ')
    )
}

/* =========================================================
   SESSION CARD
   ========================================================= */

function SessionCard({
    session,
    busy,
    onRevoke,
}) {
    const Icon =
        isMobileSession(session)
            ? Smartphone
            : Monitor

    return (
        <article className="sue-account-session">
            <div className="sue-account-session-icon">
                <Icon
                    size={25}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />
            </div>

            <div className="sue-account-session-details">
                <div className="sue-account-session-heading">
                    <h3>
                        {getSessionName(session)}
                    </h3>

                    {session.current === true && (
                        <span className="sue-account-status sue-account-status--verified">
                            Current session
                        </span>
                    )}
                </div>

                {session.browser && (
                    <p>
                        Browser: {session.browser}
                    </p>
                )}

                {session.operatingSystem && (
                    <p>
                        System: {session.operatingSystem}
                    </p>
                )}

                <p>
                    Last active:{' '}
                    {formatSessionDate(
                        session.lastActiveAt
                    )}
                </p>

                <p>
                    Signed in:{' '}
                    {formatSessionDate(
                        session.createdAt
                    )}
                </p>
            </div>

            {session.current !== true && (
                <AccountButton
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                        onRevoke(session)
                    }
                >
                    Sign Out
                </AccountButton>
            )}
        </article>
    )
}

/* =========================================================
   ACTIVE SESSIONS SECTION
   ========================================================= */

function SessionsSection({ auth }) {
    const [sessions, setSessions] =
        useState(null)

    const [confirmation, setConfirmation] =
        useState(null)

    const action = useAccountAction(auth)

    const busy =
        action.busy ||
        auth.isSubmitting

    async function loadSessions() {
        if (busy) {
            return
        }

        const response = await action.run(
            async () => {
                const result =
                    await auth.getSessions()

                return normalizeSessions(result)
            },
            {
                errorMessage:
                    'Unable to load active sessions.',
            }
        )

        if (response.ok) {
            setSessions(response.result)
        }
    }

    async function confirmAction() {
        if (!confirmation || busy) {
            return
        }

        const selected = confirmation

        if (selected.type === 'all') {
            const response = await action.run(
                () => auth.logoutAll(),
                {
                    errorMessage:
                        'Unable to sign out all sessions.',
                }
            )

            if (response.ok) {
                setConfirmation(null)

                setSessions([])
            }

            return
        }

        const response = await action.run(
            () =>
                auth.revokeSession(
                    selected.session.id
                ),
            {
                successMessage:
                    'The selected session has been signed out.',

                errorMessage:
                    'Unable to revoke the selected session.',
            }
        )

        if (response.ok) {
            setSessions((current) =>
                Array.isArray(current)
                    ? current.filter(
                        (session) =>
                            session.id !==
                            selected.session.id
                    )
                    : current
            )

            setConfirmation(null)
        }
    }

    return (
        <>
            <AccountPanel
                title="Active Sessions"
                description="Manage devices currently signed into your SUE account."
                icon={Monitor}
            >
                <ActionFeedback action={action} />

                <div className="sue-account-session-toolbar">
                    <p>
                        {sessions === null
                            ? 'Load your active sessions.'
                            : `${sessions.length} active ${sessions.length === 1
                                ? 'session'
                                : 'sessions'
                            }`}
                    </p>

                    <AccountButton
                        variant="secondary"
                        icon={RefreshCw}
                        busy={action.busy}
                        disabled={auth.isSubmitting}
                        onClick={loadSessions}
                    >
                        {sessions === null
                            ? 'Load Sessions'
                            : 'Refresh'}
                    </AccountButton>
                </div>

                {sessions !== null && (
                    sessions.length > 0 ? (
                        <div className="sue-account-session-list">
                            {sessions.map((session) => (
                                <SessionCard
                                    key={session.id}
                                    session={session}
                                    busy={busy}
                                    onRevoke={(selected) =>
                                        setConfirmation({
                                            type: 'single',
                                            session: selected,
                                        })
                                    }
                                />
                            ))}
                        </div>
                    ) : (
                        <div className="sue-account-empty">
                            <Monitor
                                size={35}
                                strokeWidth={1.5}
                                aria-hidden="true"
                            />

                            <h3>No sessions returned</h3>

                            <p>
                                Refresh to check your
                                current sessions.
                            </p>
                        </div>
                    )
                )}
            </AccountPanel>

            <AccountPanel
                title="Sign Out All Devices"
                description="End all active sessions associated with your account."
                icon={LogOut}
            >
                <p className="sue-account-muted">
                    This includes your current session.
                    You will need to sign in again.
                </p>

                <AccountButton
                    variant="danger"
                    icon={LogOut}
                    disabled={busy}
                    onClick={() =>
                        setConfirmation({
                            type: 'all',
                        })
                    }
                >
                    Sign Out All Devices
                </AccountButton>
            </AccountPanel>

            <ConfirmationDialog
                open={Boolean(confirmation)}
                title={
                    confirmation?.type === 'all'
                        ? 'Sign out all devices?'
                        : 'Sign out this device?'
                }
                description={
                    confirmation?.type === 'all'
                        ? 'All active sessions, including this session, will be ended.'
                        : 'The selected device will need to sign in again.'
                }
                confirmLabel="Sign Out"
                busy={busy}
                onConfirm={confirmAction}
                onClose={() =>
                    setConfirmation(null)
                }
            />
        </>
    )
}

/* =========================================================
   SUPPORT PANEL
   ========================================================= */

function AccountSupport() {
    return (
        <div className="sue-account-support">
            <div>
                <h3>Need some help?</h3>

                <p>
                    Contact our support team for
                    assistance with your account.
                </p>
            </div>

            <Link to="/contact">
                Contact Support

                <ArrowRight
                    size={17}
                    aria-hidden="true"
                />
            </Link>
        </div>
    )
}

/* =========================================================
   ACCOUNT UNAVAILABLE
   ========================================================= */

function AccountUnavailable({ loading }) {
    return (
        <section className="sue-account-unavailable">
            <div className="sue-account-unavailable-card">
                {loading ? (
                    <LoaderCircle
                        size={35}
                        className="sue-account-spinner"
                        aria-hidden="true"
                    />
                ) : (
                    <LockKeyhole
                        size={35}
                        strokeWidth={1.5}
                        aria-hidden="true"
                    />
                )}

                <h1>
                    {loading
                        ? 'Checking your session'
                        : 'Access your account'}
                </h1>

                <p>
                    {loading
                        ? 'Please wait while your session is verified.'
                        : 'Sign in to manage your SUE customer account.'}
                </p>

                {!loading && (
                    <Link
                        to="/login"
                        className={
                            'sue-account-button ' +
                            'sue-account-button--primary'
                        }
                    >
                        Sign In

                        <ArrowRight
                            size={18}
                            aria-hidden="true"
                        />
                    </Link>
                )}
            </div>
        </section>
    )
}

/* =========================================================
   ACCOUNT DASHBOARD
   ========================================================= */

function AccountDashboard({
    auth,
    customer,
    content,
}) {
    const navigate = useNavigate()

    const [searchParams, setSearchParams] =
        useSearchParams()

    const [showLogout, setShowLogout] =
        useState(false)

    const logoutAction =
        useAccountAction(auth)

    const navigation =
        getNavigation(content)

    const activeSection =
        getActiveSection(
            searchParams.get('section'),
            navigation
        )

    function changeSection(section) {
        const nextSection =
            getActiveSection(
                section,
                navigation
            )

        setSearchParams((current) => {
            const next =
                new URLSearchParams(current)

            if (nextSection === 'overview') {
                next.delete('section')
            } else {
                next.set(
                    'section',
                    nextSection
                )
            }

            return next
        }, {
            preventScrollReset: true,
        })
    }

    async function handleLogout() {
        const response = await logoutAction.run(
            () => auth.logout(),
            {
                errorMessage:
                    'Unable to sign out. Please try again.',
            }
        )

        if (response.ok) {
            setShowLogout(false)

            navigate('/login', {
                replace: true,
            })
        }
    }

    function renderSection() {
        switch (activeSection) {
            case 'profile':
                return (
                    <ProfileSection
                        auth={auth}
                        customer={customer}
                    />
                )

            case 'preferences':
                return (
                    <PreferencesSection
                        key={
                            auth.preferences
                                ? 'preferences-loaded'
                                : 'preferences-unloaded'
                        }
                        auth={auth}
                    />
                )

            case 'security':
                return (
                    <SecuritySection
                        auth={auth}
                        customer={customer}
                        content={content}
                        onSectionChange={changeSection}
                    />
                )

            case 'sessions':
                return (
                    <SessionsSection auth={auth} />
                )

            case 'overview':
            default:
                return (
                    <AccountOverview
                        auth={auth}
                        customer={customer}
                        content={content}
                        onSectionChange={changeSection}
                    />
                )
        }
    }

    return (
        <section className="sue-account-page sue-v2-customer sue-v2-account">
            <div className="sue-account-container">
                <Link
                    to="/"
                    className="sue-account-home-link"
                >
                    <ArrowLeft
                        size={17}
                        aria-hidden="true"
                    />

                    Back to home
                </Link>

                <header className="sue-account-page-header">
                    <span className="sue-account-eyebrow">
                        {content.eyebrow}
                    </span>

                    <h1>{content.heading}</h1>

                    <p>{content.description}</p>
                </header>

                <ActionFeedback
                    action={logoutAction}
                />

                <div className="sue-account-layout">
                    <AccountSidebar
                        customer={customer}
                        navigation={navigation}
                        activeSection={activeSection}
                        busy={
                            logoutAction.busy ||
                            auth.isSubmitting
                        }
                        onSectionChange={changeSection}
                        onLogout={() =>
                            setShowLogout(true)
                        }
                    />

                    <div className="sue-account-main">
                        {renderSection()}

                        {content.showSupport && (
                            <AccountSupport />
                        )}
                    </div>
                </div>
            </div>

            <ConfirmationDialog
                open={showLogout}
                title="Sign out of your account?"
                description="You can sign in again whenever you need to access your account."
                confirmLabel="Sign Out"
                busy={
                    logoutAction.busy ||
                    auth.isSubmitting
                }
                onConfirm={handleLogout}
                onClose={() =>
                    setShowLogout(false)
                }
            />
        </section>
    )
}

/* =========================================================
   ACCOUNT PAGE
   ========================================================= */

export default function AccountPage({
    content: providedContent,
}) {
    const auth = useOptionalAuth()

    const content =
        normalizeContent(providedContent)

    useAccountSeo(content.seo)

    if (auth?.isInitializing) {
        return <AccountUnavailable loading />
    }

    const customer =
        auth?.customer ?? auth?.user

    if (
        !auth ||
        auth.authAvailable !== true ||
        auth.isMock === true ||
        auth.isAuthenticated !== true ||
        auth.status !== 'authenticated' ||
        !customer
    ) {
        return <AccountUnavailable />
    }

    return (
        <AccountDashboard
            key={customer.id ?? customer.email}
            auth={auth}
            customer={customer}
            content={content}
        />
    )
}
