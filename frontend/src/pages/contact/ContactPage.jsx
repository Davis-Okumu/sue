import {
    contentConfig,
    IS_DEVELOPMENT,
} from '../../config/env.js'

import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import {
    ArrowRight,
    ChevronRight,
    Mail,
    Phone,
    MapPin,
    Clock3,
    MessageCircle,
    Send,
    BookOpen,
    Heart,
    Package,
    CircleHelp,
    AlertCircle,
    CheckCircle2,
    LoaderCircle,
    RefreshCw,
    Headphones,
} from 'lucide-react'

import {
    usePageContent,
    getVisibleContentItems,
} from '../../hooks/usePageContent.js'

import {
    useContactConfiguration,
    useContactSubmission,
} from '../../hooks/useSupport.js'

import {
    getCsrfServiceAvailability,
    isCsrfSecurityError,
    normalizeCsrfError,
} from '../../services/csrf.service.js'

import informationalContent from '../../data/informationalContent.js'

import './ContactPage.css'
import '../information/EditorialInformation.css'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const PAGE_KEY = 'contact'

const DEVELOPMENT_MODE =
    IS_DEVELOPMENT

const PREVIEW_ENABLED =
    contentConfig.previewEnabled

const FALLBACK_CONTENT = {
    ...informationalContent.contact,

    isMock: true,

    isPreview: true,
}

const INITIAL_FORM = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    category: '',
    subject: '',
    message: '',
    acceptedPrivacy: false,
    website: '',
}

const FIELD_DEFINITIONS = {
    firstName: {
        label: 'First Name',
        placeholder: 'First name',
        autoComplete: 'given-name',
        type: 'text',
        required: true,
        maxLength: 80,
    },

    lastName: {
        label: 'Last Name',
        placeholder: 'Last name',
        autoComplete: 'family-name',
        type: 'text',
        required: true,
        maxLength: 80,
    },

    email: {
        label: 'Email Address',
        placeholder: 'name@example.invalid',
        autoComplete: 'email',
        type: 'email',
        required: true,
        maxLength: 254,
    },

    phone: {
        label: 'Phone Number',
        placeholder: '+254...',
        autoComplete: 'tel',
        type: 'tel',
        required: false,
        maxLength: 30,
    },

    subject: {
        label: 'Subject',
        placeholder: 'What is your enquiry about?',
        type: 'text',
        required: true,
        maxLength: 150,
        fullWidth: true,
    },

    message: {
        label: 'Your Message',
        placeholder: 'How can we assist you?',
        type: 'textarea',
        required: true,
        maxLength: 3000,
        fullWidth: true,
    },
}

const SUPPORTED_SECTIONS = new Set([
    'hero',
    'contactdetails',
    'businesshours',
    'form',
    'quicklinks',
    'calltoaction',
])

const MAIN_SECTIONS = new Set([
    'contactdetails',
    'businesshours',
    'form',
])

/* =========================================================
   CONTENT HELPERS
   ========================================================= */

function isObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}

function normalizeText(value, fallback = '') {
    if (typeof value !== 'string') {
        return fallback
    }

    return value.trim() || fallback
}

function isEnabled(value) {
    return ![
        false,
        0,
        '0',
        'false',
    ].includes(value)
}

function normalizePath(value) {
    const path = normalizeText(value)

    if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        path.includes('\\') ||
        Array.from(path).some(
            (character) =>
                character.charCodeAt(0) < 32
        )
    ) {
        return ''
    }

    try {
        const base = 'https://sue.invalid'

        const url = new URL(path, base)

        if (url.origin !== base) {
            return ''
        }

        return (
            url.pathname +
            url.search +
            url.hash
        )
    } catch {
        return ''
    }
}

function normalizeEmail(value) {
    return normalizeText(value).toLowerCase()
}

function isValidEmail(value) {
    return (
        value.length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    )
}

function normalizePhone(value) {
    return normalizeText(value)
        .replace(/[\s()-]/g, '')
}

function isValidPhone(value) {
    return /^\+?[0-9]{7,15}$/.test(
        normalizePhone(value)
    )
}

function normalizeItems(value) {
    const seen = new Set()

    return getVisibleContentItems(value)
        .filter(isObject)
        .map((item, index) => ({
            ...item,

            id: String(
                item.id ??
                item.key ??
                `item-${index}`
            ),
        }))
        .filter((item) => {
            if (seen.has(item.id)) {
                return false
            }

            seen.add(item.id)

            return true
        })
}

function normalizeCategories(value) {
    const seen = new Set()

    return normalizeItems(value)
        .map((item) => ({
            value: normalizeText(
                item.value ??
                item.code ??
                item.id
            ),

            label: normalizeText(
                item.label ??
                item.title ??
                item.name
            ),
        }))
        .filter((item) => {
            if (
                !item.label ||
                !/^[a-zA-Z0-9_-]{1,80}$/.test(
                    item.value
                ) ||
                seen.has(item.value)
            ) {
                return false
            }

            seen.add(item.value)

            return true
        })
}

function normalizeFieldConfiguration(fields) {
    const source = isObject(fields)
        ? fields
        : {}

    return Object.fromEntries(
        Object.entries(
            FIELD_DEFINITIONS
        ).map(([name, defaults]) => {
            const field = isObject(source[name])
                ? source[name]
                : {}

            const enabled = isEnabled(
                field.enabled
            )

            const maximum = Number(
                field.maxLength ??
                defaults.maxLength
            )

            const maxLength =
                Number.isInteger(maximum) &&
                    maximum > 0
                    ? Math.min(
                        maximum,
                        defaults.maxLength
                    )
                    : defaults.maxLength

            return [
                name,
                {
                    ...defaults,

                    enabled,

                    required:
                        enabled &&
                        (
                            field.required === undefined
                                ? defaults.required
                                : isEnabled(field.required)
                        ),

                    maxLength,

                    label: normalizeText(
                        field.label,
                        defaults.label
                    ),

                    placeholder: normalizeText(
                        field.placeholder,
                        defaults.placeholder
                    ),
                },
            ]
        })
    )
}

function getContactHref(item) {
    const type = normalizeText(
        item.type ?? item.icon
    ).toLowerCase()

    const value = normalizeText(
        item.value
    )

    if (
        type === 'email' &&
        isValidEmail(value)
    ) {
        return `mailto:${value}`
    }

    if (
        type === 'phone' &&
        isValidPhone(value)
    ) {
        return `tel:${normalizePhone(value)}`
    }

    return normalizePath(
        item.href ??
        item.action?.href
    )
}

/* =========================================================
   FORM CONFIGURATION
   ========================================================= */

function resolveFormConfiguration(
    content,
    supportConfiguration
) {
    const remote = isObject(
        supportConfiguration
    )
        ? supportConfiguration
        : null

    const fields = normalizeFieldConfiguration(
        remote?.fields ??
        content.fields
    )

    return {
        ...content,

        title: normalizeText(
            remote?.title,
            normalizeText(
                content.title,
                'Send Us a Message'
            )
        ),

        description: normalizeText(
            remote?.description,
            normalizeText(
                content.description
            )
        ),

        enabled:
            isEnabled(content.enabled) &&
            (
                !remote ||
                remote.enabled === true
            ),

        categories: normalizeCategories(
            remote?.categories ??
            content.categories
        ),

        fields,

        privacyPath:
            normalizePath(
                remote?.privacyPath ??
                content.privacyPath
            ) || '/privacy-policy',

        requirePrivacyConsent: true,

        settings: {
            ...content.settings,
            ...remote?.settings,

            submissionEnabled: false,

            attachmentsEnabled: false,
        },

        submissionEnabled: false,
    }
}

/* =========================================================
   FORM VALIDATION
   ========================================================= */

function validateContactForm(
    form,
    configuration
) {
    const errors = {}

    for (
        const [name, field]
        of Object.entries(
            configuration.fields
        )
    ) {
        if (!field.enabled) {
            continue
        }

        const value = normalizeText(
            form[name]
        )

        if (field.required && !value) {
            errors[name] =
                `${field.label} is required.`

            continue
        }

        if (!value) {
            continue
        }

        if (value.length > field.maxLength) {
            errors[name] =
                `Use no more than ${field.maxLength} characters.`

            continue
        }

        if (
            name === 'email' &&
            !isValidEmail(
                normalizeEmail(value)
            )
        ) {
            errors[name] =
                'Enter a valid email address.'
        }

        if (
            name === 'phone' &&
            !isValidPhone(value)
        ) {
            errors[name] =
                'Enter a valid phone number.'
        }

        if (
            name === 'subject' &&
            value.length <
            Math.min(3, field.maxLength)
        ) {
            errors[name] =
                'Enter a more descriptive subject.'
        }

        if (
            name === 'message' &&
            value.length <
            Math.min(10, field.maxLength)
        ) {
            errors[name] =
                'Enter a more descriptive message.'
        }
    }

    if (
        !configuration.categories.some(
            (category) =>
                category.value === form.category
        )
    ) {
        errors.category =
            'Select an enquiry category.'
    }

    if (form.acceptedPrivacy !== true) {
        errors.acceptedPrivacy =
            'Please acknowledge the Privacy Policy.'
    }

    return errors
}

/* =========================================================
   ICON COMPONENT
   ========================================================= */

function ContactIcon({
    name,
    size = 24,
    className = '',
}) {
    const props = {
        size,

        strokeWidth: 1.6,

        className,

        'aria-hidden': true,
    }

    switch (name) {
        case 'email':
        case 'mail':
            return <Mail {...props} />

        case 'phone':
            return <Phone {...props} />

        case 'location':
        case 'map-pin':
            return <MapPin {...props} />

        case 'hours':
        case 'clock':
            return <Clock3 {...props} />

        case 'book':
        case 'book-open':
            return <BookOpen {...props} />

        case 'heart':
        case 'wellness':
            return <Heart {...props} />

        case 'package':
        case 'delivery':
            return <Package {...props} />

        case 'help':
        case 'faq':
            return <CircleHelp {...props} />

        case 'support':
        case 'headphones':
            return <Headphones {...props} />

        default:
            return <MessageCircle {...props} />
    }
}

/* =========================================================
   SHARED COMPONENTS
   ========================================================= */

function ContactBreadcrumb() {
    return (
        <nav
            className="sue-contact-breadcrumb"
            aria-label="Breadcrumb"
        >
            <Link to="/">Home</Link>

            <ChevronRight
                size={14}
                aria-hidden="true"
            />

            <span aria-current="page">
                Contact Us
            </span>
        </nav>
    )
}

function SectionHeading({
    eyebrow,
    title,
    description,
    centered = false,
}) {
    return (
        <div
            className={[
                'sue-contact-section-heading',

                centered
                    ? 'sue-contact-heading-centered'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            {eyebrow && (
                <span className="sue-contact-eyebrow">
                    {eyebrow}
                </span>
            )}

            {title && <h2>{title}</h2>}

            {description && (
                <p>{description}</p>
            )}
        </div>
    )
}

function ContactAction({
    action,
    href,
    label,
    secondary = false,
}) {
    if (
        action &&
        (
            !isEnabled(action.enabled) ||
            !isEnabled(action.visible)
        )
    ) {
        return null
    }

    const path = normalizePath(
        action?.href ??
        action?.path ??
        href
    )

    const actionLabel = normalizeText(
        action?.label ??
        action?.title ??
        label
    )

    if (!path || !actionLabel) {
        return null
    }

    return (
        <Link
            to={path}
            className={[
                'sue-contact-button',

                secondary
                    ? 'sue-contact-button-secondary'
                    : 'sue-contact-button-primary',
            ].join(' ')}
        >
            <span>{actionLabel}</span>

            <ArrowRight
                size={17}
                aria-hidden="true"
            />
        </Link>
    )
}

function ContactFeedback({
    type = 'warning',
    children,
}) {
    return (
        <div
            className={[
                'sue-contact-feedback',

                `sue-contact-feedback-${type}`,
            ].join(' ')}

            role={
                type === 'error'
                    ? 'alert'
                    : 'status'
            }
        >
            {type === 'success' ? (
                <CheckCircle2
                    size={21}
                    aria-hidden="true"
                />
            ) : (
                <AlertCircle
                    size={21}
                    aria-hidden="true"
                />
            )}

            <div>{children}</div>
        </div>
    )
}

/* =========================================================
   HERO
   ========================================================= */

function ContactHero({ content }) {
    return (
        <section className="sue-contact-hero">
            <div className="sue-contact-container">
                <div className="sue-contact-hero-inner sue-v2-info-photo-hero">
                    <div className="sue-v2-info-hero-copy">
                    {isEnabled(content.showIcon) && (
                        <div className="sue-contact-hero-icon">
                            <ContactIcon
                                name={
                                    content.icon ??
                                    'message'
                                }
                                size={36}
                            />
                        </div>
                    )}

                    {content.eyebrow && (
                        <span className="sue-contact-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    <h1>
                        {normalizeText(
                            content.title,
                            'Contact Us'
                        )}
                    </h1>

                    {content.description && (
                        <p>{content.description}</p>
                    )}
                    </div>
                    <div className="sue-v2-info-contact-photo" aria-hidden="true" />
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CONTACT DETAILS
   ========================================================= */

function ContactDetailItem({ item }) {
    const href = getContactHref(item)

    const value = normalizeText(
        item.value
    )

    return (
        <article className="sue-contact-detail">
            <div className="sue-contact-icon">
                <ContactIcon
                    name={
                        item.icon ??
                        item.type
                    }
                    size={22}
                />
            </div>

            <div className="sue-contact-detail-content">
                <h3>
                    {item.title ?? item.label}
                </h3>

                {value && (
                    href.startsWith('/') ? (
                        <Link to={href}>
                            {value}
                        </Link>
                    ) : href ? (
                        <a href={href}>
                            {value}
                        </a>
                    ) : (
                        <p>{value}</p>
                    )
                )}

                {item.description && (
                    <small>
                        {item.description}
                    </small>
                )}
            </div>
        </article>
    )
}

function ContactDetails({ content }) {
    const items = normalizeItems(
        content.items
    )

    return (
        <section className="sue-contact-panel">
            <SectionHeading
                title={content.title}
                description={content.description}
            />

            {items.length ? (
                <div className="sue-contact-details-list">
                    {items.map((item) => (
                        <ContactDetailItem
                            key={item.id}
                            item={item}
                        />
                    ))}
                </div>
            ) : (
                <div className="sue-contact-empty">
                    <MessageCircle
                        size={24}
                        aria-hidden="true"
                    />

                    <p>
                        {normalizeText(
                            content.emptyMessage,
                            'Contact details will be published when they are available.'
                        )}
                    </p>
                </div>
            )}
        </section>
    )
}

/* =========================================================
   BUSINESS HOURS
   ========================================================= */

function ContactBusinessHours({ content }) {
    const items = normalizeItems(
        content.items
    )

    if (!items.length) {
        return null
    }

    return (
        <section className="sue-contact-panel">
            <div className="sue-contact-panel-title">
                <Clock3
                    size={23}
                    strokeWidth={1.6}
                    aria-hidden="true"
                />

                <h2>
                    {normalizeText(
                        content.title,
                        'Business Hours'
                    )}
                </h2>
            </div>

            <dl className="sue-contact-hours">
                {items.map((item) => (
                    <div
                        key={item.id}
                        className="sue-contact-hours-row"
                    >
                        <dt>
                            {item.day ?? item.label}
                        </dt>

                        <dd>
                            {item.closed === true
                                ? 'Closed'
                                : item.hours ??
                                'Unavailable'}
                        </dd>
                    </div>
                ))}
            </dl>

            {content.timezone && (
                <p className="sue-contact-timezone">
                    Time zone: {content.timezone}
                </p>
            )}

            {content.note && (
                <p className="sue-contact-hours-note">
                    {content.note}
                </p>
            )}
        </section>
    )
}

/* =========================================================
   DYNAMIC FORM FIELD
   ========================================================= */

function ContactField({
    idPrefix,
    name,
    configuration,
    value,
    error,
    showCharacterCount = false,
    onChange,
}) {
    if (!configuration?.enabled) {
        return null
    }

    const id = `${idPrefix}-${name}`

    const isTextarea =
        configuration.type === 'textarea'

    const describedBy = [
        error ? `${id}-error` : '',

        isTextarea && showCharacterCount
            ? `${id}-count`
            : '',
    ].filter(Boolean).join(' ') || undefined

    const commonProps = {
        id,

        name,

        value,

        required: configuration.required,

        maxLength: configuration.maxLength,

        placeholder: configuration.placeholder,

        'aria-invalid': Boolean(error),

        'aria-describedby': describedBy,

        onChange: (event) => {
            onChange(
                name,
                event.target.value
            )
        },
    }

    return (
        <div
            className={[
                'sue-contact-field',

                configuration.fullWidth
                    ? 'sue-contact-field-full'
                    : '',
            ].filter(Boolean).join(' ')}
        >
            <label htmlFor={id}>
                {configuration.label}

                {configuration.required ? (
                    <span
                        className="sue-contact-required"
                        aria-hidden="true"
                    >
                        *
                    </span>
                ) : (
                    <span className="sue-contact-optional">
                        (Optional)
                    </span>
                )}
            </label>

            {isTextarea ? (
                <textarea
                    {...commonProps}
                    rows={6}
                />
            ) : (
                <input
                    {...commonProps}
                    type={configuration.type}
                    autoComplete={
                        configuration.autoComplete
                    }
                />
            )}

            {(error ||
                (isTextarea && showCharacterCount)) && (
                    <div className="sue-contact-field-footer">
                        {error && (
                            <span
                                id={`${id}-error`}
                                className="sue-contact-field-error"
                            >
                                {error}
                            </span>
                        )}

                        {isTextarea &&
                            showCharacterCount && (
                                <span
                                    id={`${id}-count`}
                                    className="sue-contact-character-count"
                                >
                                    {value.length}
                                    {' / '}
                                    {configuration.maxLength}
                                </span>
                            )}
                    </div>
                )}
        </div>
    )
}

/* =========================================================
   ENQUIRY CATEGORY FIELD
   ========================================================= */

function ContactCategoryField({
    idPrefix,
    categories,
    value,
    error,
    onChange,
}) {
    const id = `${idPrefix}-category`

    const selectedValue = categories.some(
        (category) =>
            category.value === value
    )
        ? value
        : ''

    return (
        <div className="sue-contact-field sue-contact-field-full">
            <label htmlFor={id}>
                Enquiry Category

                <span
                    className="sue-contact-required"
                    aria-hidden="true"
                >
                    *
                </span>
            </label>

            <select
                id={id}
                name="category"
                value={selectedValue}
                required
                aria-invalid={Boolean(error)}
                aria-describedby={
                    error
                        ? `${id}-error`
                        : undefined
                }
                onChange={(event) => {
                    onChange(
                        'category',
                        event.target.value
                    )
                }}
            >
                <option value="">
                    Select an enquiry category
                </option>

                {categories.map((category) => (
                    <option
                        key={category.value}
                        value={category.value}
                    >
                        {category.label}
                    </option>
                ))}
            </select>

            {error && (
                <span
                    id={`${id}-error`}
                    className="sue-contact-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   PRIVACY ACKNOWLEDGEMENT
   ========================================================= */

function ContactPrivacyConsent({
    idPrefix,
    configuration,
    checked,
    error,
    onChange,
}) {
    const id =
        `${idPrefix}-acceptedPrivacy`

    return (
        <div className="sue-contact-privacy">
            <label
                htmlFor={id}
                className="sue-contact-checkbox-label"
            >
                <input
                    id={id}
                    name="acceptedPrivacy"
                    type="checkbox"
                    checked={checked}
                    required
                    aria-invalid={Boolean(error)}
                    aria-describedby={
                        error
                            ? `${id}-error`
                            : undefined
                    }
                    onChange={(event) => {
                        onChange(
                            'acceptedPrivacy',
                            event.target.checked
                        )
                    }}
                />

                <span>
                    {normalizeText(
                        configuration.privacyLabel,
                        'I have read and understood the Privacy Policy.'
                    )}
                </span>
            </label>

            <Link
                to={configuration.privacyPath}
                className="sue-contact-privacy-link"
            >
                Read our Privacy Policy
            </Link>

            {error && (
                <span
                    id={`${id}-error`}
                    className="sue-contact-field-error"
                >
                    {error}
                </span>
            )}
        </div>
    )
}

/* =========================================================
   CONTACT FORM
   ========================================================= */

function ContactForm({
    content,
    support,
    previewEnabled = false,
    useProvidedContent = false,
}) {
    const idPrefix = useId()

    const [form, setForm] = useState(
        () => ({ ...INITIAL_FORM })
    )

    const [errors, setErrors] =
        useState({})

    const [feedback, setFeedback] =
        useState(null)

    const [consentedPolicyVersion, setConsentedPolicyVersion] =
        useState(null)

    const mountedRef = useRef(false)

    const pageRequestRef = useRef(false)

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false
        }
    }, [])

    const remoteConfiguration =
        useProvidedContent
            ? null
            : support.configuration

    const configuration =
        resolveFormConfiguration(
            content,
            remoteConfiguration
        )

    const configurationReady =
        useProvidedContent ||
        Boolean(remoteConfiguration)

    const canPreview =
        DEVELOPMENT_MODE &&
        PREVIEW_ENABLED &&
        previewEnabled === true &&
        configurationReady &&
        configuration.enabled &&
        (
            useProvidedContent ||
            remoteConfiguration?.isMock === true ||
            remoteConfiguration?.isPreview === true
        ) &&
        !support.isRefreshing &&
        !support.hasError

    const hasMessageField =
        configuration.fields.message.enabled

    /*
     * Security readiness is derived from the dedicated
     * CSRF service without acquiring or storing tokens
     * in the page.
     *
     * The submission hook and contact service enforce
     * their own independent availability checks.
     */

    const csrfAvailability =
        getCsrfServiceAvailability()

    const securityIntegrationReady =
        csrfAvailability.available === true

    const currentPolicyVersion =
        remoteConfiguration?.privacyPolicyVersion ??
        null

    const submission = useContactSubmission({
        configuration: remoteConfiguration,

        enabled:
            securityIntegrationReady &&
            !useProvidedContent &&
            configurationReady &&
            configuration.enabled &&
            support.submissionEnabled === true &&
            !support.isLoading &&
            !support.isRefreshing &&
            !support.hasError &&
            !canPreview,
    })

    const canSubmit =
        securityIntegrationReady &&
        submission.canSubmit === true &&
        !useProvidedContent &&
        !canPreview &&
        hasMessageField &&
        configuration.categories.length > 0 &&
        remoteConfiguration?.privacyPolicyAvailable === true &&
        typeof currentPolicyVersion === 'string' &&
        currentPolicyVersion.length > 0 &&
        currentPolicyVersion.length <= 50

    const canValidate =
        (
            canPreview ||
            canSubmit
        ) &&
        hasMessageField &&
        configuration.categories.length > 0

    const isSubmitting =
        submission.isSubmitting === true

    const privacyConsentCurrent =
        form.acceptedPrivacy === true &&
        (
            canPreview ||
            (
                typeof currentPolicyVersion === 'string' &&
                consentedPolicyVersion === currentPolicyVersion
            )
        )

    /*
     * Consent applies only to the policy version that
     * the customer explicitly accepted.
     */

    useEffect(() => {
        if (
            consentedPolicyVersion !== null &&
            consentedPolicyVersion !== currentPolicyVersion
        ) {
            setForm((previous) => ({
                ...previous,

                acceptedPrivacy: false,
            }))

            setConsentedPolicyVersion(null)

            setErrors((previous) => ({
                ...previous,

                acceptedPrivacy:
                    'The privacy policy has changed. Please review it again.',
            }))

            setFeedback(null)
        }
    }, [
        currentPolicyVersion,
        consentedPolicyVersion,
    ])

    function updateField(name, value) {
        if (
            pageRequestRef.current ||
            isSubmitting
        ) {
            return
        }

        setForm((previous) => ({
            ...previous,

            [name]: value,
        }))

        if (name === 'acceptedPrivacy') {
            setConsentedPolicyVersion(
                value === true &&
                typeof currentPolicyVersion === 'string'
                    ? currentPolicyVersion
                    : null
            )
        }

        setErrors((previous) => ({
            ...previous,

            [name]: '',
        }))

        submission.clearError(name)

        setFeedback(null)
    }

    function resetForm() {
        if (
            pageRequestRef.current ||
            isSubmitting
        ) {
            return
        }

        submission.reset()

        setForm({ ...INITIAL_FORM })

        setConsentedPolicyVersion(null)

        setErrors({})

        setFeedback(null)
    }

    function focusInvalidField(field) {
        const visibleField =
            field === 'privacyPolicyVersion'
                ? 'acceptedPrivacy'
                : field

        if (
            !Object.prototype.hasOwnProperty.call(
                INITIAL_FORM,
                visibleField
            ) ||
            visibleField === 'website'
        ) {
            return
        }

        document.getElementById(
            `${idPrefix}-${visibleField}`
        )?.focus()
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            pageRequestRef.current ||
            isSubmitting
        ) {
            return
        }

        if (!canValidate) {
            setFeedback({
                type: 'warning',

                message:
                    'Online enquiry submission is unavailable.',
            })

            return
        }

        /*
         * Preserve the existing honeypot.
         * Never transmit a populated honeypot field.
         */

        if (form.website) {
            return
        }

        setFeedback(null)

        /*
         * Development preview remains entirely local.
         * No submission service is called in this branch.
         */

        if (canPreview) {
            const validationErrors =
                validateContactForm(
                    form,
                    configuration
                )

            setErrors(validationErrors)

            const invalidFields =
                Object.keys(validationErrors)

            if (invalidFields.length) {
                setFeedback({
                    type: 'error',

                    message:
                        'Please correct the highlighted fields.',
                })

                focusInvalidField(
                    invalidFields[0]
                )

                return
            }

            setFeedback({
                type: 'success',

                message:
                    'Preview validation passed. Your message has not been sent or stored.',
            })

            return
        }

        /*
         * Real submission branch.
         * Remains unreachable until security integration
         * and the effective service flags are enabled.
         */

        if (!canSubmit) {
            return
        }

        if (!privacyConsentCurrent) {
            setErrors((previous) => ({
                ...previous,

                acceptedPrivacy:
                    'Please review and accept the current privacy policy.',
            }))

            setFeedback({
                type: 'error',

                message:
                    'Privacy consent is required.',
            })

            focusInvalidField('acceptedPrivacy')

            return
        }

        pageRequestRef.current = true

        setErrors({})

        try {
            /*
             * Explicit field allowlist.
             * No customer identifier or authentication
             * credentials are accepted from the form.
             */

            const payload = {
                firstName: form.firstName,

                lastName: form.lastName,

                email: form.email,

                phone: form.phone,

                category: form.category,

                subject: form.subject,

                message: form.message,

                acceptedPrivacy:
                    privacyConsentCurrent,

                privacyPolicyVersion:
                    consentedPolicyVersion,

                website: form.website,
            }

            const result =
                await submission.submit(payload)

            if (!mountedRef.current) {
                return
            }

            if (result?.duplicate === true) {
                return
            }

            if (result?.cancelled === true) {
                setFeedback({
                    type: 'warning',

                    message:
                        'The request was interrupted. Receipt could not be confirmed.',
                })

                return
            }

            if (
                result?.accepted === true &&
                result?.isMock === false &&
                result?.isPreview === false
            ) {
                /*
                 * Clear personal information only after
                 * a confirmed real acknowledgement.
                 */

                setForm({ ...INITIAL_FORM })

                setConsentedPolicyVersion(null)

                setErrors({})

                setFeedback({
                    type: 'success',

                    message:
                        'Your enquiry has been received.',
                })

                return
            }

            const fieldErrors =
                result?.fieldErrors &&
                typeof result.fieldErrors === 'object'
                    ? { ...result.fieldErrors }
                    : {}

            if (fieldErrors.privacyPolicyVersion) {
                fieldErrors.acceptedPrivacy =
                    'Please review and accept the current privacy policy.'

                delete fieldErrors.privacyPolicyVersion
            }

            setErrors(fieldErrors)

            const invalidFields =
                Object.keys(fieldErrors)

            if (
                result?.error?.code ===
                    'CONTACT_PRIVACY_POLICY_CHANGED' ||
                result?.error?.code ===
                    'CONTACT_PRIVACY_POLICY_UNAVAILABLE'
            ) {
                setForm((previous) => ({
                    ...previous,

                    acceptedPrivacy: false,
                }))

                setConsentedPolicyVersion(null)

                support.refresh?.()
            }

            const submissionError =
                result?.error

            const securityError =
                Boolean(submissionError) &&
                isCsrfSecurityError(submissionError)

            const feedbackMessage =
                securityError
                    ? (
                        normalizeCsrfError(
                            submissionError
                        )?.message ||
                        'Your security session could not be verified. Please refresh and try again.'
                    )
                    : (
                        submissionError?.message ||
                        'Your enquiry could not be submitted. Please try again later.'
                    )

            /*
             * Preserve the entered form when a security
             * or authentication error occurs.
             *
             * Never retry a contact POST automatically.
             */

            setFeedback({
                type: 'error',

                message: feedbackMessage,
            })

            if (invalidFields.length) {
                focusInvalidField(
                    invalidFields[0]
                )
            }
        } catch {
            if (mountedRef.current) {
                setFeedback({
                    type: 'error',

                    message:
                        'Your enquiry could not be confirmed. Please try again later.',
                })
            }
        } finally {
            pageRequestRef.current = false
        }
    }

    if (!configuration.enabled) {
        return null
    }

    if (
        !useProvidedContent &&
        support.isLoading &&
        !configurationReady
    ) {
        return (
            <section className="sue-contact-panel sue-contact-form-panel">
                <div
                    className="sue-contact-inline-state"
                    role="status"
                >
                    <LoaderCircle
                        size={26}
                        className="sue-contact-spinner"
                        aria-hidden="true"
                    />

                    <p>
                        Loading enquiry configuration...
                    </p>
                </div>
            </section>
        )
    }

    return (
        <section className="sue-contact-panel sue-contact-form-panel">
            <SectionHeading
                title={configuration.title}
                description={configuration.description}
            />

            {!useProvidedContent &&
                support.hasError && (
                    <ContactFeedback type="warning">
                        <p>
                            Unable to load the enquiry
                            configuration.
                        </p>

                        <button
                            type="button"
                            className="sue-contact-text-button"
                            onClick={support.retry}
                        >
                            Try again
                        </button>
                    </ContactFeedback>
                )}

            {!canSubmit && !canPreview && (
                <ContactFeedback type="warning">
                    <p>
                        Online message submission is
                        currently unavailable.
                    </p>
                </ContactFeedback>
            )}

            {canPreview && (
                <div
                    className="sue-contact-preview-note"
                    role="note"
                >
                    Development preview. Use fictional
                    sample information only. No messages
                    will be transmitted.
                </div>
            )}

            {!configuration.categories.length && (
                <ContactFeedback type="warning">
                    <p>
                        Enquiry categories are currently
                        unavailable.
                    </p>
                </ContactFeedback>
            )}

            {!hasMessageField && (
                <ContactFeedback type="warning">
                    <p>
                        The message field is not configured.
                    </p>
                </ContactFeedback>
            )}

            <form
                className="sue-contact-form"
                onSubmit={handleSubmit}
                aria-busy={isSubmitting}
                noValidate
            >
                <fieldset disabled={!canValidate || isSubmitting}>
                    <div className="sue-contact-form-grid">
                        {[
                            'firstName',
                            'lastName',
                            'email',
                            'phone',
                        ].map((name) => (
                            <ContactField
                                key={name}
                                idPrefix={idPrefix}
                                name={name}
                                configuration={
                                    configuration.fields[name]
                                }
                                value={form[name]}
                                error={errors[name]}
                                onChange={updateField}
                            />
                        ))}

                        <ContactCategoryField
                            idPrefix={idPrefix}
                            categories={
                                configuration.categories
                            }
                            value={form.category}
                            error={errors.category}
                            onChange={updateField}
                        />

                        <ContactField
                            idPrefix={idPrefix}
                            name="subject"
                            configuration={
                                configuration.fields.subject
                            }
                            value={form.subject}
                            error={errors.subject}
                            onChange={updateField}
                        />

                        <ContactField
                            idPrefix={idPrefix}
                            name="message"
                            configuration={
                                configuration.fields.message
                            }
                            value={form.message}
                            error={errors.message}
                            showCharacterCount={
                                configuration.settings
                                    .showCharacterCount !== false
                            }
                            onChange={updateField}
                        />
                    </div>

                    <div
                        className="sue-contact-honeypot"
                        aria-hidden="true"
                    >
                        <label
                            htmlFor={`${idPrefix}-website`}
                        >
                            Leave this field empty
                        </label>

                        <input
                            id={`${idPrefix}-website`}
                            name="website"
                            value={form.website}
                            tabIndex={-1}
                            autoComplete="off"
                            onChange={(event) => {
                                updateField(
                                    'website',
                                    event.target.value
                                )
                            }}
                        />
                    </div>

                    <ContactPrivacyConsent
                        idPrefix={idPrefix}
                        configuration={configuration}
                        checked={form.acceptedPrivacy}
                        error={errors.acceptedPrivacy}
                        onChange={updateField}
                    />

                    {feedback && (
                        <ContactFeedback
                            type={feedback.type}
                        >
                            <p>{feedback.message}</p>
                        </ContactFeedback>
                    )}

                    <div className="sue-contact-form-actions">
                        <button
                            type="submit"
                            className="sue-contact-button sue-contact-button-primary"
                            disabled={!canValidate || isSubmitting}
                        >
                            {isSubmitting ? (
                                <LoaderCircle
                                    size={17}
                                    className="sue-contact-spinner"
                                    aria-hidden="true"
                                />
                            ) : (
                                <Send
                                    size={17}
                                    aria-hidden="true"
                                />
                            )}

                            {isSubmitting
                                ? normalizeText(
                                    remoteConfiguration?.submittingLabel,
                                    'Sending Message...'
                                )
                                : canPreview
                                    ? 'Validate Preview'
                                    : normalizeText(
                                        configuration.submitLabel,
                                        'Send Message'
                                    )}
                        </button>

                        <button
                            type="button"
                            className="sue-contact-button sue-contact-button-secondary"
                            onClick={resetForm}
                            disabled={isSubmitting}
                        >
                            Clear Form
                        </button>
                    </div>
                </fieldset>
            </form>
        </section>
    )
}

/* =========================================================
   QUICK SUPPORT LINKS
   ========================================================= */

function ContactQuickLinks({ content }) {
    const items = normalizeItems(content.items)

    if (!items.length) {
        return null
    }

    return (
        <section className="sue-contact-quick-links">
            <div className="sue-contact-container">
                <SectionHeading
                    eyebrow={content.eyebrow}
                    title={content.title}
                    description={content.description}
                    centered
                />

                <div className="sue-contact-quick-grid">
                    {items.map((item) => {
                        const action = item.action

                        const actionEnabled =
                            !action ||
                            (
                                isEnabled(action.enabled) &&
                                isEnabled(action.visible)
                            )

                        const path = [
                            action?.href,
                            action?.path,
                            item.href,
                            item.path,
                        ]
                            .map((value) => normalizePath(value))
                            .find(Boolean) || ''

                        const title = normalizeText(
                            item.title,
                            normalizeText(
                                item.label,
                                normalizeText(
                                    action?.label,
                                    'Resource'
                                )
                            )
                        )

                        const cardContent = (
                            <>
                                <div className="sue-contact-icon">
                                    <ContactIcon
                                        name={item.icon}
                                        size={27}
                                    />
                                </div>

                                <h3>{title}</h3>

                                {item.description && (
                                    <p>{item.description}</p>
                                )}
                            </>
                        )

                        if (!path || !actionEnabled) {
                            return (
                                <article
                                    key={item.id}
                                    className="sue-contact-quick-card"
                                >
                                    {cardContent}
                                </article>
                            )
                        }

                        return (
                            <Link
                                key={item.id}
                                to={path}
                                className="sue-contact-quick-card sue-contact-resource-link"
                            >
                                {cardContent}

                                <span className="sue-contact-resource-arrow">
                                    <ArrowRight
                                        size={19}
                                        aria-hidden="true"
                                    />
                                </span>
                            </Link>
                        )
                    })}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   CALL TO ACTION
   ========================================================= */

function ContactCallToAction({ content }) {
    return (
        <section className="sue-contact-cta">
            <div className="sue-contact-container">
                <div className="sue-contact-cta-inner">
                    {isEnabled(content.showIcon) && (
                        <ContactIcon
                            name={
                                content.icon ??
                                'book'
                            }
                            size={36}
                        />
                    )}

                    {content.eyebrow && (
                        <span className="sue-contact-eyebrow">
                            {content.eyebrow}
                        </span>
                    )}

                    <h2>{content.title}</h2>

                    {content.description && (
                        <p>{content.description}</p>
                    )}

                    <div className="sue-contact-form-actions">
                        <ContactAction
                            action={
                                content.primaryAction ??
                                content.action
                            }
                            href={content.href}
                            label={content.label}
                        />

                        <ContactAction
                            action={content.secondaryAction}
                            secondary
                        />
                    </div>
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   LOADING AND ERROR STATES
   ========================================================= */

function ContactLoading() {
    return (
        <div
            className="sue-contact-state"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                size={36}
                className="sue-contact-spinner"
                aria-hidden="true"
            />

            <h1>Loading Contact Page</h1>

            <p>Please wait a moment.</p>
        </div>
    )
}

function ContactError({
    error,
    onRetry,
    canRetry = true,
}) {
    return (
        <div
            className="sue-contact-state"
            role="status"
        >
            <AlertCircle
                size={38}
                strokeWidth={1.5}
                aria-hidden="true"
            />

            <h1>
                Contact information unavailable
            </h1>

            <p>
                {error ||
                    'The Contact page could not be loaded.'}
            </p>

            <div className="sue-contact-form-actions">
                {canRetry && (
                    <button
                        type="button"
                        className="sue-contact-button sue-contact-button-primary"
                        onClick={onRetry}
                    >
                        <RefreshCw
                            size={17}
                            aria-hidden="true"
                        />

                        Try Again
                    </button>
                )}

                <ContactAction
                    href="/"
                    label="Back to Home"
                    secondary
                />
            </div>
        </div>
    )
}

function ContactRefreshStatus({
    isRefreshing,
    hasError,
    onRetry,
}) {
    if (!isRefreshing && !hasError) {
        return null
    }

    return (
        <div
            className="sue-contact-refresh-status"
            role="status"
            aria-live="polite"
        >
            {isRefreshing ? (
                <>
                    <LoaderCircle
                        size={16}
                        className="sue-contact-spinner"
                        aria-hidden="true"
                    />

                    <span>
                        Updating contact information...
                    </span>
                </>
            ) : (
                <>
                    <AlertCircle
                        size={16}
                        aria-hidden="true"
                    />

                    <span>
                        Unable to refresh contact information.
                    </span>

                    <button
                        type="button"
                        className="sue-contact-text-button"
                        onClick={onRetry}
                    >
                        Try again
                    </button>
                </>
            )}
        </div>
    )
}

/* =========================================================
   DYNAMIC SECTION GROUPING
   ========================================================= */

function getContactSections(sections) {
    if (!Array.isArray(sections)) {
        return []
    }

    const seen = new Set()

    return sections
        .filter(
            (section) =>
                section?.enabled === true &&
                isObject(section.content)
        )
        .map((section) => ({
            ...section,

            key: normalizeText(
                section.key
            ).toLowerCase(),
        }))
        .filter((section) => {
            if (
                !SUPPORTED_SECTIONS.has(
                    section.key
                ) ||
                seen.has(section.key)
            ) {
                return false
            }

            if (
                section.key === 'businesshours' &&
                !normalizeItems(
                    section.content.items
                ).length
            ) {
                return false
            }

            seen.add(section.key)

            return true
        })
        .sort(
            (first, second) =>
                first.sortOrder -
                second.sortOrder
        )
}

function groupContactSections(sections) {
    const groups = []

    for (const section of sections) {
        if (MAIN_SECTIONS.has(section.key)) {
            const previous =
                groups[groups.length - 1]

            if (previous?.type === 'main') {
                previous.sections.push(section)
            } else {
                groups.push({
                    id: `main-${section.key}`,

                    type: 'main',

                    sections: [section],
                })
            }

            continue
        }

        groups.push({
            id: section.key,

            type: section.key,

            content: section.content,
        })
    }

    return groups
}

/* =========================================================
   MAIN CONTACT SECTION
   ========================================================= */

function ContactMainSection({
    sections,
    support,
    previewEnabled,
    useProvidedContent,
}) {
    const formSection = sections.find(
        (section) =>
            section.key === 'form'
    )

    const sidebarSections = sections.filter(
        (section) =>
            section.key !== 'form'
    )

    const hasSidebar =
        sidebarSections.length > 0

    const hasForm =
        Boolean(formSection) &&
        (
            useProvidedContent ||
            support.configuration?.enabled !== false
        )

    const formFirst =
        sections[0]?.key === 'form'

    if (!hasSidebar && !hasForm) {
        return null
    }

    return (
        <section className="sue-contact-main">
            <div className="sue-contact-container">
                <div
                    className={[
                        'sue-contact-main-grid',

                        !hasSidebar || !hasForm
                            ? 'sue-contact-main-single'
                            : '',

                        formFirst &&
                            hasSidebar &&
                            hasForm
                            ? 'sue-contact-main-form-first'
                            : '',
                    ].filter(Boolean).join(' ')}
                >
                    {hasSidebar && (
                        <aside className="sue-contact-sidebar">
                            {sidebarSections.map(
                                (section) => {
                                    if (
                                        section.key ===
                                        'contactdetails'
                                    ) {
                                        return (
                                            <ContactDetails
                                                key={section.key}
                                                content={
                                                    section.content
                                                }
                                            />
                                        )
                                    }

                                    return (
                                        <ContactBusinessHours
                                            key={section.key}
                                            content={
                                                section.content
                                            }
                                        />
                                    )
                                }
                            )}
                        </aside>
                    )}

                    {hasForm && (
                        <ContactForm
                            content={formSection.content}
                            support={support}
                            previewEnabled={previewEnabled}
                            useProvidedContent={
                                useProvidedContent
                            }
                        />
                    )}
                </div>
            </div>
        </section>
    )
}

/* =========================================================
   SECTION RENDERER
   ========================================================= */

function ContactSection({
    section,
    support,
    previewEnabled,
    useProvidedContent,
}) {
    switch (section.type) {
        case 'hero':
            return (
                <ContactHero
                    content={section.content}
                />
            )

        case 'main':
            return (
                <ContactMainSection
                    sections={section.sections}
                    support={support}
                    previewEnabled={previewEnabled}
                    useProvidedContent={
                        useProvidedContent
                    }
                />
            )

        case 'quicklinks':
            return (
                <ContactQuickLinks
                    content={section.content}
                />
            )

        case 'calltoaction':
            return (
                <ContactCallToAction
                    content={section.content}
                />
            )

        default:
            return null
    }
}

/* =========================================================
   MAIN CONTACT PAGE
   ========================================================= */

export default function ContactPage({
    content: providedContent,

    enabled = true,

    previewEnabled = PREVIEW_ENABLED,
}) {
    const page = usePageContent(
        PAGE_KEY,
        {
            enabled,

            content: providedContent,

            fallbackContent: FALLBACK_CONTENT,

            allowFallback: PREVIEW_ENABLED,

            allowPreview: PREVIEW_ENABLED,

            includeDisabled: false,

            applySeo: true,

            refreshOnReconnect: true,

            refreshOnFocus: false,

            keepPreviousContent: true,
        }
    )

    const sections = getContactSections(
        page.visibleSections
    )

    const hasForm = sections.some(
        (section) =>
            section.key === 'form'
    )

    const support = useContactConfiguration({
        enabled:
            enabled &&
            hasForm &&
            !page.isUsingProvidedContent,

        refreshOnReconnect: true,
    })

    const groups = groupContactSections(
        sections
    )

    const hasHero = sections.some(
        (section) =>
            section.key === 'hero'
    )

    const showPreviewNotice =
        DEVELOPMENT_MODE &&
        (
            page.isPreview ||
            page.isMock ||
            (
                PREVIEW_ENABLED &&
                !page.isUsingProvidedContent
            )
        )

    if (page.isLoading && !groups.length) {
        return (
            <div className="sue-contact-page">
                <ContactLoading />
            </div>
        )
    }

    if (!enabled || !groups.length) {
        return (
            <div className="sue-contact-page">
                <ContactError
                    error={page.errorMessage}
                    onRetry={page.retry}
                    canRetry={
                        enabled &&
                        !page.isUsingProvidedContent
                    }
                />
            </div>
        )
    }

    return (
        <div
            className="sue-contact-page sue-v2-info sue-v2-contact"
            aria-busy={
                page.isRefreshing ||
                support.isRefreshing
            }
        >
            {isEnabled(
                page.settings?.showBreadcrumb
            ) && (
                    <div className="sue-contact-container">
                        <ContactBreadcrumb />
                    </div>
                )}

            {showPreviewNotice && (
                <div className="sue-contact-preview-banner">
                    Development preview — sample page content.
                </div>
            )}

            <ContactRefreshStatus
                isRefreshing={page.isRefreshing}
                hasError={page.hasError}
                onRetry={page.retry}
            />

            {!hasHero && (
                <div className="sue-contact-container">
                    <h1 className="sue-contact-fallback-title">
                        Contact Us
                    </h1>
                </div>
            )}

            {groups.map((section) => (
                <ContactSection
                    key={section.id}
                    section={section}
                    support={support}
                    previewEnabled={previewEnabled}
                    useProvidedContent={
                        page.isUsingProvidedContent
                    }
                />
            ))}
        </div>
    )
}