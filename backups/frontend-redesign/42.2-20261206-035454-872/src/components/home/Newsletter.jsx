/* =========================================================
   SUE - Books, Wellness & Growth
   Homepage Newsletter
   File: src/components/home/Newsletter.jsx
========================================================= */

import {
    useEffect,
    useId,
    useRef,
    useState,
} from 'react'

import { Link } from 'react-router-dom'

import {
    ArrowRight,
    Mail,
    UserRound,
    CheckCircle2,
    CircleAlert,
    LoaderCircle,
    RefreshCw,
} from 'lucide-react'

import {
    getSectionContent,
} from '../../services/content.service.js'

import {
    getNewsletterConfiguration,
    getNewsletterServiceAvailability,
    isNewsletterConfigurationReady,
    validateNewsletterSubscription,
    subscribeToNewsletter,
    resendNewsletterConfirmation,
    isNewsletterPrivacyPolicyError,
    isNewsletterRateLimitError,
    getNewsletterFieldErrors,
} from '../../services/newsletter.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './Newsletter.css'


/* =========================================================
   1. PRESENTATION DEFAULTS
========================================================= */

const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,

    eyebrow: 'Stay Connected',

    heading: 'Join Our Community',

    description: '',

    emailLabel: 'Email Address',

    emailPlaceholder: 'Enter your email address',

    nameLabel: 'Your Name',

    namePlaceholder: 'Your name (optional)',

    buttonLabel: 'Subscribe',

    submittingLabel: 'Subscribing...',

    consentLabel:
        'I agree to receive newsletter emails from SUE.',

    privacyLabel: 'Privacy Policy',

    privacyNote:
        'You can unsubscribe at any time.',

    showIcon: true,

    showPrivacyNote: true,

    showNameField: true,
})


const ACCEPTED_MESSAGE =
    'If confirmation is required, an email will be sent to the address provided.'


/* =========================================================
   2. SAFE PRESENTATION HELPERS
========================================================= */

function isContentObject(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        !Array.isArray(value)
    )
}


function isCancelled(error, signal) {
    return (
        signal?.aborted ||
        isRequestCancelled(error) ||
        error?.name === 'AbortError'
    )
}


function getSubscriptionError(error) {
    if (isNewsletterPrivacyPolicyError(error)) {
        return (
            'Please review the current privacy policy ' +
            'and provide your consent again.'
        )
    }

    if (isNewsletterRateLimitError(error)) {
        return (
            'Too many requests. ' +
            'Please try again later.'
        )
    }

    switch (error?.code) {
        case 'INVALID_EMAIL':
            return 'Please enter a valid email address.'

        case 'CONSENT_REQUIRED':
            return 'Please provide your consent.'

        case 'NEWSLETTER_DISABLED':
        case 'NEWSLETTER_UNAVAILABLE':
        case 'NEWSLETTER_MOCK_MODE':
        case 'NEWSLETTER_CREDENTIALS_REQUIRED':
            return (
                'Newsletter subscriptions are ' +
                'currently unavailable.'
            )

        case 'NEWSLETTER_DELIVERY_FAILED':
            return (
                'Email delivery is currently unavailable. ' +
                'Please try again later.'
            )

        case 'NEWSLETTER_VALIDATION_FAILED':
            return 'Please review your subscription information.'

        default:
            return (
                'We could not complete your request. ' +
                'Please try again later.'
            )
    }
}


/* =========================================================
   3. CONTENT LOADING STATE
========================================================= */

function NewsletterLoadingState() {
    return (
        <section
            className="sue-newsletter"
            aria-label="Newsletter"
            aria-busy="true"
        >
            <div
                className="sue-newsletter-skeleton"
                role="status"
            >
                <span className="sr-only">
                    Loading newsletter information.
                </span>

                <div
                    className="sue-newsletter-skeleton-icon"
                    aria-hidden="true"
                />

                <div
                    className="sue-newsletter-skeleton-line sue-newsletter-skeleton-line--short"
                    aria-hidden="true"
                />

                <div
                    className="sue-newsletter-skeleton-line sue-newsletter-skeleton-line--heading"
                    aria-hidden="true"
                />

                <div
                    className="sue-newsletter-skeleton-line"
                    aria-hidden="true"
                />

                <div
                    className="sue-newsletter-skeleton-input"
                    aria-hidden="true"
                />
            </div>
        </section>
    )
}


/* =========================================================
   4. CONTENT ERROR STATE
========================================================= */

function NewsletterErrorState({ onRetry }) {
    return (
        <section
            className="sue-newsletter"
            aria-label="Newsletter"
        >
            <div
                className="sue-newsletter-content-error"
                role="alert"
            >
                <CircleAlert aria-hidden="true" />

                <h3>Newsletter Unavailable</h3>

                <p>
                    We could not load the newsletter section.
                    Please try again.
                </p>

                <button
                    type="button"
                    className="sue-newsletter-retry"
                    onClick={onRetry}
                >
                    <RefreshCw aria-hidden="true" />
                    Try Again
                </button>
            </div>
        </section>
    )
}


/* =========================================================
   5. CONFIGURATION LOADING STATE
========================================================= */

function ConfigurationLoading() {
    return (
        <div
            className="sue-newsletter-config-state"
            role="status"
            aria-live="polite"
        >
            <LoaderCircle
                className="sue-newsletter-spinner"
                aria-hidden="true"
            />

            <span>
                Loading subscription settings...
            </span>
        </div>
    )
}


/* =========================================================
   6. SUBSCRIPTION UNAVAILABLE STATE
========================================================= */

function ConfigurationUnavailable({
    message,
    onRetry,
    retryAvailable,
}) {
    return (
        <div className="sue-newsletter-unavailable">
            <CircleAlert aria-hidden="true" />

            <div>
                <h3>
                    Subscriptions Unavailable
                </h3>

                <p>
                    {message ||
                        'Newsletter subscriptions are currently unavailable.'}
                </p>

                {retryAvailable && (
                    <button
                        type="button"
                        className="sue-newsletter-text-button"
                        onClick={onRetry}
                    >
                        <RefreshCw aria-hidden="true" />
                        Try Again
                    </button>
                )}
            </div>
        </div>
    )
}


/* =========================================================
   7. GENERIC ACCEPTANCE STATE

   Never claim that an email has definitely been
   delivered or that the address is subscribed.
========================================================= */

function NewsletterSuccess({
    onResend,
    onReset,
}) {
    return (
        <div
            className="sue-newsletter-success"
            role="status"
            aria-live="polite"
        >
            <CheckCircle2
                className="sue-newsletter-success-icon"
                aria-hidden="true"
            />

            <h3>Request Received</h3>

            <p>{ACCEPTED_MESSAGE}</p>

            <p>
                If you receive a confirmation email,
                follow its link to complete your subscription.
                You may also want to check your spam folder.
            </p>

            <div className="sue-newsletter-success-actions">
                <button
                    type="button"
                    className="sue-newsletter-text-button"
                    onClick={onResend}
                >
                    <RefreshCw aria-hidden="true" />
                    Resend Confirmation
                </button>

                <button
                    type="button"
                    className="sue-newsletter-text-button"
                    onClick={onReset}
                >
                    Use Another Email
                </button>
            </div>
        </div>
    )
}


/* =========================================================
   8. FIELD ERROR COMPONENT
========================================================= */

function FieldError({ id, message }) {
    if (!message) {
        return null
    }

    return (
        <p
            id={id}
            className="sue-newsletter-field-error"
            role="alert"
        >
            {message}
        </p>
    )
}


/* =========================================================
   9. NEWSLETTER FORM
========================================================= */

function NewsletterForm({ content }) {
    const formId = useId()

    const emailRef = useRef(null)
    const nameRef = useRef(null)
    const consentRef = useRef(null)
    const requestRef = useRef(null)

    const [email, setEmail] = useState('')
    const [name, setName] = useState('')
    const [website, setWebsite] = useState('')

    /*
     * Store the policy version actually accepted,
     * rather than a standalone consent boolean.
     */

    const [acceptedVersion, setAcceptedVersion] =
        useState(null)

    const [errors, setErrors] = useState({})

    const [mode, setMode] =
        useState('subscribe')

    const [result, setResult] =
        useState(null)

    const [isSubmitting, setIsSubmitting] =
        useState(false)

    const [configVersion, setConfigVersion] =
        useState(0)

    const [configState, setConfigState] =
        useState({
            status: 'loading',
            data: null,
            message: null,
            version: -1,
        })

    const configuration = configState.data

    const localAvailability =
        getNewsletterServiceAvailability(mode)

    const configLoading =
        configState.version !== configVersion ||
        configState.status === 'loading'

    const configurationReady =
        !configLoading &&
        configState.status === 'success' &&
        isNewsletterConfigurationReady(configuration) &&
        localAvailability.available === true

    const consent =
        configurationReady &&
        acceptedVersion !== null &&
        acceptedVersion ===
            configuration.privacyPolicyVersion

    const isResend =
        mode === 'resendConfirmation'

    const showName =
        !isResend &&
        content.showNameField !== false


    /* =====================================================
       10. LOAD SERVER CONFIGURATION
    ===================================================== */

    useEffect(() => {
        const controller = new AbortController()

        let active = true

        async function loadConfiguration() {
            try {
                const response =
                    await getNewsletterConfiguration({
                        signal: controller.signal,
                    })

                if (!active) {
                    return
                }

                setConfigState({
                    status: 'success',
                    data: response,
                    message: null,
                    version: configVersion,
                })
            } catch (error) {
                if (
                    !active ||
                    isCancelled(
                        error,
                        controller.signal
                    )
                ) {
                    return
                }

                setConfigState({
                    status: 'error',
                    data: null,
                    message:
                        getSubscriptionError(error),
                    version: configVersion,
                })
            }
        }

        loadConfiguration()

        return () => {
            active = false
            controller.abort()
        }
    }, [configVersion])


    /* =====================================================
       11. CANCEL SUBMISSION ON UNMOUNT
    ===================================================== */

    useEffect(() => {
        return () => {
            requestRef.current?.abort()
            requestRef.current = null
        }
    }, [])


    /* =====================================================
       12. FORM INPUT HANDLERS
    ===================================================== */

    function clearErrors(...fields) {
        setErrors((previous) => {
            const next = { ...previous }

            for (const field of fields) {
                delete next[field]
            }

            return next
        })
    }


    function handleEmailChange(event) {
        setEmail(event.target.value)

        clearErrors(
            'email',
            'form',
            'submission'
        )
    }


    function handleNameChange(event) {
        setName(event.target.value)

        clearErrors(
            'name',
            'form',
            'submission'
        )
    }


    function handleConsentChange(event) {
        setAcceptedVersion(
            event.target.checked &&
            configurationReady
                ? configuration.privacyPolicyVersion
                : null
        )

        clearErrors(
            'consent',
            'privacyPolicyVersion',
            'submission'
        )
    }


    function refreshConfiguration() {
        if (requestRef.current) {
            return
        }

        setAcceptedVersion(null)

        setConfigVersion(
            (previous) => previous + 1
        )
    }


    /* =====================================================
       13. MODE SWITCHING
    ===================================================== */

    function switchMode(nextMode) {
        if (requestRef.current) {
            return
        }

        setMode(nextMode)
        setResult(null)
        setAcceptedVersion(null)
        setWebsite('')
        setErrors({})
    }


    function resetForm() {
        if (requestRef.current) {
            return
        }

        setEmail('')
        setName('')
        setWebsite('')
        setAcceptedVersion(null)
        setErrors({})
        setResult(null)
        setMode('subscribe')
    }


    /* =====================================================
       14. FOCUS INVALID FIELDS
    ===================================================== */

    function focusFirstError(fieldErrors) {
        if (fieldErrors.email) {
            emailRef.current?.focus()
        } else if (fieldErrors.name) {
            nameRef.current?.focus()
        } else if (
            fieldErrors.consent ||
            fieldErrors.privacyPolicyVersion
        ) {
            consentRef.current?.focus()
        }
    }


    /* =====================================================
       15. SUBMISSION
    ===================================================== */

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            requestRef.current ||
            isSubmitting ||
            !configurationReady
        ) {
            return
        }

        const input = {
            email,

            consent,

            privacyPolicyVersion:
                acceptedVersion,

            website,
        }

        if (showName && name.trim()) {
            input.name = name
        }

        const validation =
            validateNewsletterSubscription(
                input,
                configuration
            )

        if (!validation.valid) {
            setErrors(validation.errors)

            focusFirstError(
                validation.errors
            )

            return
        }

        const controller =
            new AbortController()

        requestRef.current = controller

        setIsSubmitting(true)
        setErrors({})

        try {
            const operation =
                isResend
                    ? resendNewsletterConfirmation
                    : subscribeToNewsletter

            const response =
                await operation(
                    validation.data,
                    {
                        configuration,

                        signal:
                            controller.signal,
                    }
                )

            if (controller.signal.aborted) {
                return
            }

            if (response?.accepted !== true) {
                throw new Error(
                    'Invalid subscription acknowledgement.'
                )
            }

            setResult({
                accepted: true,
            })

            setAcceptedVersion(null)
            setWebsite('')
        } catch (error) {
            if (
                isCancelled(
                    error,
                    controller.signal
                )
            ) {
                return
            }

            const fieldErrors =
                getNewsletterFieldErrors(error)

            setErrors({
                ...fieldErrors,

                submission:
                    getSubscriptionError(error),
            })

            if (
                isNewsletterPrivacyPolicyError(error)
            ) {
                setAcceptedVersion(null)

                setConfigVersion(
                    (previous) => previous + 1
                )
            } else {
                focusFirstError(fieldErrors)
            }
        } finally {
            if (
                requestRef.current === controller
            ) {
                requestRef.current = null
                setIsSubmitting(false)
            }
        }
    }


    /* =====================================================
       16. SUCCESS STATE
    ===================================================== */

    if (result?.accepted) {
        return (
            <NewsletterSuccess
                onResend={() => {
                    switchMode(
                        'resendConfirmation'
                    )
                }}
                onReset={resetForm}
            />
        )
    }


    /* =====================================================
       17. CONFIGURATION LOADING
    ===================================================== */

    if (configLoading) {
        return <ConfigurationLoading />
    }


    /* =====================================================
       18. CONFIGURATION UNAVAILABLE
    ===================================================== */

    if (!configurationReady) {
        return (
            <ConfigurationUnavailable
                message={
                    localAvailability.message ||
                    configState.message
                }
                onRetry={refreshConfiguration}
                retryAvailable={
                    localAvailability.available === true
                }
            />
        )
    }


    /* =====================================================
       19. FORM RENDER
    ===================================================== */

    return (
        <form
            className="sue-newsletter-form"
            onSubmit={handleSubmit}
            noValidate
            aria-busy={isSubmitting}
        >
            {isResend && (
                <div className="sue-newsletter-mode">
                    <h3>
                        Resend Confirmation
                    </h3>

                    <p>
                        Enter your email address and review
                        the current privacy policy to request
                        another confirmation email.
                    </p>
                </div>
            )}

            {/* Optional subscriber name */}

            {showName && (
                <div className="sue-newsletter-field">
                    <label
                        htmlFor={`${formId}-name`}
                        className="sr-only"
                    >
                        {content.nameLabel}
                    </label>

                    <div className="sue-newsletter-input-wrapper">
                        <UserRound
                            className="sue-newsletter-input-icon"
                            aria-hidden="true"
                        />

                        <input
                            ref={nameRef}
                            id={`${formId}-name`}
                            name="name"
                            type="text"
                            autoComplete="name"
                            maxLength={255}
                            placeholder={
                                content.namePlaceholder
                            }
                            value={name}
                            onChange={handleNameChange}
                            disabled={isSubmitting}
                            aria-invalid={
                                Boolean(errors.name)
                            }
                            aria-describedby={
                                errors.name
                                    ? `${formId}-name-error`
                                    : undefined
                            }
                            className={[
                                'sue-newsletter-input',

                                errors.name
                                    ? 'sue-newsletter-input--invalid'
                                    : '',
                            ].filter(Boolean).join(' ')}
                        />
                    </div>

                    <FieldError
                        id={`${formId}-name-error`}
                        message={errors.name}
                    />
                </div>
            )}

            {/* Email and submit button */}

            <div className="sue-newsletter-field">
                <label
                    htmlFor={`${formId}-email`}
                    className="sr-only"
                >
                    {content.emailLabel}
                </label>

                <div className="sue-newsletter-input-row">
                    <div className="sue-newsletter-input-wrapper">
                        <Mail
                            className="sue-newsletter-input-icon"
                            aria-hidden="true"
                        />

                        <input
                            ref={emailRef}
                            id={`${formId}-email`}
                            name="email"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            maxLength={254}
                            placeholder={
                                content.emailPlaceholder
                            }
                            value={email}
                            onChange={handleEmailChange}
                            disabled={isSubmitting}
                            required
                            aria-invalid={
                                Boolean(errors.email)
                            }
                            aria-describedby={
                                errors.email
                                    ? `${formId}-email-error`
                                    : undefined
                            }
                            className={[
                                'sue-newsletter-input',

                                errors.email
                                    ? 'sue-newsletter-input--invalid'
                                    : '',
                            ].filter(Boolean).join(' ')}
                        />
                    </div>

                    <button
                        type="submit"
                        className="sue-newsletter-submit"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <>
                                <LoaderCircle
                                    className="sue-newsletter-spinner"
                                    aria-hidden="true"
                                />

                                <span>
                                    {isResend
                                        ? 'Requesting...'
                                        : content.submittingLabel}
                                </span>
                            </>
                        ) : (
                            <>
                                <span>
                                    {isResend
                                        ? 'Resend'
                                        : content.buttonLabel}
                                </span>

                                <ArrowRight
                                    aria-hidden="true"
                                />
                            </>
                        )}
                    </button>
                </div>

                <FieldError
                    id={`${formId}-email-error`}
                    message={errors.email}
                />
            </div>

            {/* Honeypot: not intended for visitors */}

            <div
                className="sue-newsletter-honeypot"
                aria-hidden="true"
            >
                <label htmlFor={`${formId}-website`}>
                    Leave this field empty
                </label>

                <input
                    id={`${formId}-website`}
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(event) => {
                        setWebsite(event.target.value)
                    }}
                />
            </div>

            {/* Explicit privacy consent */}

            <div className="sue-newsletter-consent">
                <label
                    htmlFor={`${formId}-consent`}
                    className="sue-newsletter-consent-label"
                >
                    <input
                        ref={consentRef}
                        id={`${formId}-consent`}
                        name="consent"
                        type="checkbox"
                        checked={consent}
                        onChange={handleConsentChange}
                        disabled={isSubmitting}
                        required
                        aria-invalid={
                            Boolean(
                                errors.consent ||
                                errors.privacyPolicyVersion
                            )
                        }
                        aria-describedby={
                            errors.consent ||
                            errors.privacyPolicyVersion
                                ? `${formId}-consent-error`
                                : `${formId}-privacy`
                        }
                    />

                    <span>
                        {content.consentLabel}
                        {' '}
                        I have reviewed the current
                        privacy policy.
                    </span>
                </label>

                <FieldError
                    id={`${formId}-consent-error`}
                    message={
                        errors.consent ||
                        errors.privacyPolicyVersion
                    }
                />
            </div>

            {/* Privacy information */}

            <p
                id={`${formId}-privacy`}
                className="sue-newsletter-privacy"
            >
                {content.showPrivacyNote !== false &&
                    content.privacyNote && (
                        <span>
                            {content.privacyNote}{' '}
                        </span>
                    )}

                <Link
                    to="/privacy-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                >
                    {content.privacyLabel}
                </Link>
            </p>

            <p className="sue-newsletter-opt-in-note">
                <Mail aria-hidden="true" />

                <span>
                    Email confirmation is required
                    to complete your subscription.
                </span>
            </p>

            {/* Submission feedback */}

            {(errors.form || errors.submission) && (
                <div
                    className="sue-newsletter-submit-error"
                    role="alert"
                >
                    <CircleAlert aria-hidden="true" />

                    <span>
                        {errors.submission ||
                            errors.form}
                    </span>
                </div>
            )}

            {/* Subscribe / resend mode switching */}

            <div className="sue-newsletter-mode-actions">
                {isResend ? (
                    <button
                        type="button"
                        className="sue-newsletter-text-button"
                        disabled={isSubmitting}
                        onClick={() => {
                            switchMode('subscribe')
                        }}
                    >
                        Back to Subscription
                    </button>
                ) : (
                    <>
                        <span>
                            Already requested a subscription?
                        </span>

                        <button
                            type="button"
                            className="sue-newsletter-text-button"
                            disabled={isSubmitting}
                            onClick={() => {
                                switchMode(
                                    'resendConfirmation'
                                )
                            }}
                        >
                            Resend Confirmation
                        </button>
                    </>
                )}
            </div>
        </form>
    )
}


/* =========================================================
   20. MAIN NEWSLETTER COMPONENT

   Preserve the existing content and className
   component interface.

   The previous source prop is no longer transmitted
   because the backend uses a strict request schema.
========================================================= */

function Newsletter({
    content,
    className = '',
}) {
    const headingId = useId()

    const hasProvidedContent =
        content !== undefined

    const [requestVersion, setRequestVersion] =
        useState(0)

    const [requestState, setRequestState] =
        useState({
            status: 'idle',
            content: null,
            version: null,
        })


    /* =====================================================
       21. LOAD CMS CONTENT
    ===================================================== */

    useEffect(() => {
        if (hasProvidedContent) {
            return
        }

        const controller =
            new AbortController()

        let active = true

        async function loadContent() {
            try {
                const result =
                    await getSectionContent(
                        'home',
                        'newsletter',
                        {
                            signal:
                                controller.signal,
                        }
                    )

                if (!active) {
                    return
                }

                setRequestState({
                    status: 'success',
                    content: result,
                    version: requestVersion,
                })
            } catch (error) {
                if (
                    !active ||
                    isCancelled(
                        error,
                        controller.signal
                    )
                ) {
                    return
                }

                setRequestState({
                    status:
                        error?.status === 404
                            ? 'success'
                            : 'error',

                    content: null,

                    version: requestVersion,
                })
            }
        }

        loadContent()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        hasProvidedContent,
        requestVersion,
    ])


    /* =====================================================
       22. RESOLVE PRESENTATION STATE
    ===================================================== */

    const isLoading =
        !hasProvidedContent &&
        (
            requestState.status === 'idle' ||
            requestState.version !== requestVersion
        )

    const hasError =
        !hasProvidedContent &&
        !isLoading &&
        requestState.status === 'error'

    const resolvedContent =
        hasProvidedContent
            ? content
            : requestState.content

    if (isLoading) {
        return <NewsletterLoadingState />
    }

    if (hasError) {
        return (
            <NewsletterErrorState
                onRetry={() => {
                    setRequestVersion(
                        (previous) => previous + 1
                    )
                }}
            />
        )
    }

    if (!isContentObject(resolvedContent)) {
        return null
    }

    const sectionContent = {
        ...DEFAULT_SETTINGS,
        ...resolvedContent,
    }

    if (
        sectionContent.enabled === false ||
        sectionContent.enabled === 0
    ) {
        return null
    }


    /* =====================================================
       23. RENDER SECTION
    ===================================================== */

    return (
        <section
            className={[
                'sue-newsletter',
                className,
            ].filter(Boolean).join(' ')}
            aria-labelledby={headingId}
        >
            <div className="sue-newsletter-container">
                {sectionContent.showIcon !== false && (
                    <div
                        className="sue-newsletter-icon"
                        aria-hidden="true"
                    >
                        <Mail />
                    </div>
                )}

                {sectionContent.eyebrow && (
                    <span className="sue-newsletter-eyebrow">
                        {sectionContent.eyebrow}
                    </span>
                )}

                <h2
                    id={headingId}
                    className="sue-newsletter-heading"
                >
                    {sectionContent.heading ||
                        DEFAULT_SETTINGS.heading}
                </h2>

                {sectionContent.description && (
                    <p className="sue-newsletter-description">
                        {sectionContent.description}
                    </p>
                )}

                <NewsletterForm
                    content={sectionContent}
                />
            </div>
        </section>
    )
}


export default Newsletter
