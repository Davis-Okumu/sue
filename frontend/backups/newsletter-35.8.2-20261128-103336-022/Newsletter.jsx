
/* =========================================================
   SUE — Books, Wellness & Growth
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
    CheckCircle2,
    CircleAlert,
    LoaderCircle,
    RefreshCw,
} from 'lucide-react'

import {
    getSectionContent,
} from '../../services/content.service.js'

import {
    subscribeToNewsletter,
    normalizeNewsletterEmail,
    isValidNewsletterEmail,
} from '../../services/newsletter.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './Newsletter.css'

/* =========================================================
   DEFAULT PRESENTATION SETTINGS
   ========================================================= */

const DEFAULT_SETTINGS = {
    enabled: true,

    eyebrow: 'Stay Connected',

    heading: 'Join Our Community',

    description: '',

    emailLabel: 'Email Address',

    emailPlaceholder: 'Enter your email address',

    buttonLabel: 'Subscribe',

    submittingLabel: 'Subscribing...',

    consentLabel:
        'I agree to receive newsletter emails from SUE.',

    privacyLabel: 'Privacy Policy',

    privacyPath: '/privacy-policy',

    privacyNote:
        'You can unsubscribe at any time.',

    successHeading:
        'Thank You for Joining Us!',

    successMessage:
        'Please check your inbox to confirm your subscription.',

    duplicateMessage:
        'This email address is already subscribed ' +
        'or awaiting confirmation.',

    showIcon: true,

    showPrivacyNote: true,
}

/* =========================================================
   INTERNAL LINK VALIDATION
   ========================================================= */

function getPrivacyPath(path) {
    if (
        typeof path === 'string' &&
        path.startsWith('/') &&
        !path.startsWith('//') &&
        !path.includes('\\')
    ) {
        return path
    }

    return '/privacy-policy'
}

/* =========================================================
   SUBMISSION ERROR MESSAGE
   ========================================================= */

function getSubscriptionError(error) {
    if (error?.code === 'INVALID_EMAIL') {
        return 'Please enter a valid email address.'
    }

    if (error?.code === 'CONSENT_REQUIRED') {
        return 'Please agree to receive newsletter emails.'
    }

    if (error?.status === 429) {
        return (
            'Too many subscription attempts. ' +
            'Please try again shortly.'
        )
    }

    if (!error?.status) {
        return (
            'Unable to connect. Please check your connection ' +
            'and try again.'
        )
    }

    return (
        'We could not process your subscription. ' +
        'Please try again.'
    )
}

/* =========================================================
   LOADING STATE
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
                    className="sue-newsletter-skeleton-line sue-newsletter-skeleton-line--medium"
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
   CONTENT ERROR STATE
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

                <h3>
                    Newsletter Unavailable
                </h3>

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
   SUBSCRIPTION SUCCESS
   ========================================================= */

function NewsletterSuccess({
    result,
    content,
}) {
    const isDuplicate =
        result.status === 'already_subscribed'

    let message

    if (result.mock) {
        message =
            'Development mode: subscription simulated successfully. ' +
            'No email has been sent.'
    } else if (isDuplicate) {
        message = content.duplicateMessage
    } else if (result.confirmationRequired) {
        message = content.successMessage
    } else {
        message =
            'You have successfully subscribed to the SUE newsletter.'
    }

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

            <h3>
                {isDuplicate
                    ? 'You Are Already on Our List'
                    : content.successHeading}
            </h3>

            <p>
                {message}
            </p>

        </div>
    )
}

/* =========================================================
   NEWSLETTER FORM
   ========================================================= */

function NewsletterForm({
    content,
    source,
}) {
    const formId = useId()

    const emailInputRef = useRef(null)

    const consentInputRef = useRef(null)

    const requestRef = useRef(null)

    const [email, setEmail] = useState('')

    const [consent, setConsent] = useState(false)

    const [errors, setErrors] = useState({})

    const [isSubmitting, setIsSubmitting] =
        useState(false)

    const [result, setResult] = useState(null)

    /* =====================================================
       CANCEL ACTIVE REQUEST ON UNMOUNT
       ===================================================== */

    useEffect(() => {
        return () => {
            requestRef.current?.abort()
            requestRef.current = null
        }
    }, [])

    /* =====================================================
       INPUT HANDLERS
       ===================================================== */

    function handleEmailChange(event) {
        setEmail(event.target.value)

        setErrors((previous) => ({
            ...previous,

            email: undefined,

            submission: undefined,
        }))
    }

    function handleConsentChange(event) {
        setConsent(event.target.checked)

        setErrors((previous) => ({
            ...previous,

            consent: undefined,

            submission: undefined,
        }))
    }

    /* =====================================================
       FORM VALIDATION
       ===================================================== */

    function validateForm() {
        const nextErrors = {}

        if (!isValidNewsletterEmail(email)) {
            nextErrors.email =
                'Please enter a valid email address.'
        }

        if (!consent) {
            nextErrors.consent =
                'Please confirm your consent to subscribe.'
        }

        setErrors(nextErrors)

        if (nextErrors.email) {
            emailInputRef.current?.focus()
        } else if (nextErrors.consent) {
            consentInputRef.current?.focus()
        }

        return Object.keys(nextErrors).length === 0
    }

    /* =====================================================
       SUBMIT SUBSCRIPTION
       ===================================================== */

    async function handleSubmit(event) {
        event.preventDefault()

        if (
            isSubmitting ||
            requestRef.current
        ) {
            return
        }

        if (!validateForm()) {
            return
        }

        const controller = new AbortController()

        requestRef.current = controller

        setIsSubmitting(true)

        setErrors({})

        try {
            const response =
                await subscribeToNewsletter(
                    {
                        email:
                            normalizeNewsletterEmail(email),

                        consent,

                        source,
                    },
                    {
                        signal: controller.signal,
                    }
                )

            if (controller.signal.aborted) {
                return
            }

            setResult(response)

            setEmail('')

            setConsent(false)
        } catch (error) {
            if (
                controller.signal.aborted ||
                isRequestCancelled(error)
            ) {
                return
            }

            setErrors({
                submission:
                    getSubscriptionError(error),
            })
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
       SUCCESS STATE
       ===================================================== */

    if (result) {
        return (
            <NewsletterSuccess
                result={result}
                content={content}
            />
        )
    }

    /* =====================================================
       RENDER FORM
       ===================================================== */

    return (
        <form
            className="sue-newsletter-form"
            onSubmit={handleSubmit}
            noValidate
            aria-busy={isSubmitting}
        >
            {/* ============================================
                EMAIL ADDRESS
                ============================================ */}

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
                            ref={emailInputRef}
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
                                    {content.submittingLabel}
                                </span>
                            </>
                        ) : (
                            <>
                                <span>
                                    {content.buttonLabel}
                                </span>

                                <ArrowRight
                                    aria-hidden="true"
                                />
                            </>
                        )}
                    </button>

                </div>

                {errors.email && (
                    <p
                        id={`${formId}-email-error`}
                        className="sue-newsletter-field-error"
                        role="alert"
                    >
                        {errors.email}
                    </p>
                )}

            </div>

            {/* ============================================
                SUBSCRIPTION CONSENT
                ============================================ */}

            <div className="sue-newsletter-consent">

                <label
                    htmlFor={`${formId}-consent`}
                    className="sue-newsletter-consent-label"
                >
                    <input
                        ref={consentInputRef}
                        id={`${formId}-consent`}
                        name="consent"
                        type="checkbox"
                        checked={consent}
                        onChange={handleConsentChange}
                        disabled={isSubmitting}
                        required
                        aria-invalid={
                            Boolean(errors.consent)
                        }
                        aria-describedby={
                            errors.consent
                                ? `${formId}-consent-error`
                                : undefined
                        }
                    />

                    <span>
                        {content.consentLabel}
                    </span>

                </label>

                {errors.consent && (
                    <p
                        id={`${formId}-consent-error`}
                        className="sue-newsletter-field-error"
                        role="alert"
                    >
                        {errors.consent}
                    </p>
                )}

            </div>

            {/* ============================================
                SUBMISSION ERROR
                ============================================ */}

            {errors.submission && (
                <div
                    className="sue-newsletter-submit-error"
                    role="alert"
                >
                    <CircleAlert aria-hidden="true" />

                    <span>
                        {errors.submission}
                    </span>
                </div>
            )}

            {/* ============================================
                PRIVACY INFORMATION
                ============================================ */}

            <p className="sue-newsletter-privacy">

                {content.showPrivacyNote !== false &&
                    content.privacyNote && (
                        <span>
                            {content.privacyNote}{' '}
                        </span>
                    )}

                <Link
                    to={getPrivacyPath(
                        content.privacyPath
                    )}
                >
                    {content.privacyLabel}
                </Link>

            </p>

        </form>
    )
}

/* =========================================================
   NEWSLETTER COMPONENT
   ========================================================= */

function Newsletter({
    content,
    source = 'homepage',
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
       FETCH NEWSLETTER CONTENT
       ===================================================== */

    useEffect(() => {
        if (hasProvidedContent) {
            return
        }

        const controller = new AbortController()

        let active = true

        async function loadContent() {
            try {
                const result = await getSectionContent(
                    'home',
                    'newsletter',
                    {
                        signal: controller.signal,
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
                    isRequestCancelled(error)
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
       DISPLAY STATE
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

    const resolvedContent = hasProvidedContent
        ? content
        : requestState.content

    /* =====================================================
       LOADING STATE
       ===================================================== */

    if (isLoading) {
        return <NewsletterLoadingState />
    }

    /* =====================================================
       ERROR STATE
       ===================================================== */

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

    /* =====================================================
       DISABLED SECTION
       ===================================================== */

    if (
        !resolvedContent ||
        typeof resolvedContent !== 'object' ||
        Array.isArray(resolvedContent)
    ) {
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
       RENDER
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

                {/* ========================================
                    NEWSLETTER ICON
                    ======================================== */}

                {sectionContent.showIcon !== false &&
                    sectionContent.showIcon !== 0 && (
                        <div
                            className="sue-newsletter-icon"
                            aria-hidden="true"
                        >
                            <Mail />
                        </div>
                    )}

                {/* ========================================
                    SECTION CONTENT
                    ======================================== */}

                {sectionContent.eyebrow && (
                    <span className="sue-newsletter-eyebrow">
                        {sectionContent.eyebrow}
                    </span>
                )}

                <h2
                    id={headingId}
                    className="sue-newsletter-heading"
                >
                    {sectionContent.heading}
                </h2>

                {sectionContent.description && (
                    <p className="sue-newsletter-description">
                        {sectionContent.description}
                    </p>
                )}

                {/* ========================================
                    SUBSCRIPTION FORM
                    ======================================== */}

                <NewsletterForm
                    content={sectionContent}
                    source={source}
                />

            </div>
        </section>
    )
}

export default Newsletter
