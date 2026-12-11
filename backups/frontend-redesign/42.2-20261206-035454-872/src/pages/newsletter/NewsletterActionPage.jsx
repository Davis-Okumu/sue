/* =========================================================
   SUE - Books, Wellness & Growth
   Shared Newsletter Action Page
   File: src/pages/newsletter/NewsletterActionPage.jsx
========================================================= */

import {
    useEffect,
    useRef,
    useState,
} from 'react'

import {
    Link,
    useLocation,
    useNavigate,
} from 'react-router-dom'

import {
    Mail,
    MailCheck,
    MailX,
    CircleAlert,
    CheckCircle2,
    LoaderCircle,
    ArrowLeft,
    RefreshCw,
} from 'lucide-react'

import {
    isValidNewsletterToken,
    getNewsletterConfiguration,
    getNewsletterServiceAvailability,
    confirmNewsletterSubscription,
    unsubscribeFromNewsletter,
    isNewsletterTokenError,
    isNewsletterRateLimitError,
} from '../../services/newsletter.service.js'

import {
    isRequestCancelled,
} from '../../services/api.js'

import './NewsletterActionPage.css'
import '../information/EditorialFinish.css'


/* =========================================================
   1. PAGE CONFIGURATION
========================================================= */

const PAGE_SETTINGS = Object.freeze({
    confirm: Object.freeze({
        title: 'Confirm Your Subscription',

        eyebrow: 'Newsletter Confirmation',

        description:
            'Confirm that you would like to receive updates from SUE.',

        buttonLabel:
            'Confirm Subscription',

        submittingLabel:
            'Confirming Subscription...',

        successTitle:
            'Subscription Confirmed',

        successMessage:
            'Your newsletter subscription has been confirmed.',

        invalidTitle:
            'Invalid Confirmation Link',

        invalidMessage:
            'This confirmation link is invalid or has expired. You can request another confirmation email from our newsletter section.',

        unavailableMessage:
            'Newsletter confirmation is currently unavailable.',

        configurationField:
            'confirmationEnabled',

        operation:
            confirmNewsletterSubscription,

        icon: MailCheck,
    }),

    unsubscribe: Object.freeze({
        title: 'Unsubscribe from Newsletter',

        eyebrow: 'Newsletter Preferences',

        description:
            'You can stop receiving newsletter emails from SUE at any time.',

        buttonLabel:
            'Unsubscribe',

        submittingLabel:
            'Processing Request...',

        successTitle:
            'Unsubscribe Request Received',

        successMessage:
            'If this link belongs to an active subscription, it has been unsubscribed.',

        invalidTitle:
            'Invalid Unsubscribe Link',

        invalidMessage:
            'This unsubscribe link is invalid. Please use the link provided in your newsletter email or contact our support team.',

        unavailableMessage:
            'The unsubscribe service is currently unavailable. Please contact our support team if the problem continues.',

        configurationField:
            'unsubscribeEnabled',

        operation:
            unsubscribeFromNewsletter,

        icon: MailX,
    }),
})


/* =========================================================
   2. SECURE TOKEN EXTRACTION

   Accept only the fragment format:

   #token=<64 lowercase hexadecimal characters>

   Query-string tokens are intentionally unsupported.
========================================================= */

export function extractNewsletterActionToken(hash) {
    if (
        typeof hash !== 'string' ||
        hash.length !== 71
    ) {
        return null
    }

    const match =
        /^#token=([a-f0-9]{64})$/u.exec(hash)

    if (
        !match ||
        !isValidNewsletterToken(match[1])
    ) {
        return null
    }

    return match[1]
}


/* =========================================================
   3. SAFE ERROR MESSAGES
========================================================= */

function getActionError(error, settings) {
    if (isNewsletterTokenError(error)) {
        return {
            terminal: true,

            message:
                settings.invalidMessage,
        }
    }

    if (isNewsletterRateLimitError(error)) {
        return {
            terminal: false,

            message:
                'Too many requests. Please try again later.',
        }
    }

    if (
        error?.status === 503 ||
        error?.code === 'NEWSLETTER_UNAVAILABLE'
    ) {
        return {
            terminal: false,

            message:
                settings.unavailableMessage,
        }
    }

    return {
        terminal: false,

        message:
            'We could not complete your request. Please try again.',
    }
}


/* =========================================================
   4. ACTION CONTENT
========================================================= */

function NewsletterActionContent({
    mode,
    settings,
}) {
    const location = useLocation()
    const navigate = useNavigate()

    const tokenRef = useRef(
        extractNewsletterActionToken(location.hash)
    )

    const requestRef = useRef(null)
    const mountedRef = useRef(false)
    const headingRef = useRef(null)

    const [tokenAvailable, setTokenAvailable] =
        useState(Boolean(tokenRef.current))

    const [configurationVersion, setConfigurationVersion] =
        useState(0)

    const [configuration, setConfiguration] =
        useState({
            status: 'loading',
            available: false,
        })

    const [actionState, setActionState] =
        useState({
            status: 'idle',
            message: null,
        })


    /* =====================================================
       5. REMOVE TOKEN FROM THE VISIBLE URL

       Retain the token only in component memory.
       Refreshing the page requires reopening the email link.
    ===================================================== */

    useEffect(() => {
        if (!location.hash) {
            return
        }

        const nextToken =
            extractNewsletterActionToken(
                location.hash
            )

        requestRef.current?.abort()
        requestRef.current = null

        tokenRef.current = nextToken

        setTokenAvailable(
            Boolean(nextToken)
        )

        setActionState({
            status: 'idle',
            message: null,
        })

        navigate(
            {
                pathname: location.pathname,
                search: '',
                hash: '',
            },
            {
                replace: true,
            }
        )
    }, [
        location.hash,
        location.pathname,
        navigate,
    ])


    /* =====================================================
       6. PAGE LIFECYCLE
    ===================================================== */

    useEffect(() => {
        mountedRef.current = true

        return () => {
            mountedRef.current = false

            requestRef.current?.abort()
            requestRef.current = null
        }
    }, [])


    /* =====================================================
       7. LOAD SERVER CONFIGURATION
    ===================================================== */

    useEffect(() => {
        if (!tokenAvailable) {
            return
        }

        const controller =
            new AbortController()

        let active = true

        async function loadConfiguration() {
            const localAvailability =
                getNewsletterServiceAvailability(
                    mode
                )

            if (
                localAvailability.available !== true
            ) {
                if (active) {
                    setConfiguration({
                        status: 'error',
                        available: false,
                    })
                }

                return
            }

            try {
                const response =
                    await getNewsletterConfiguration({
                        signal: controller.signal,
                    })

                if (!active) {
                    return
                }

                setConfiguration({
                    status: 'success',

                    available:
                        response[
                            settings.configurationField
                        ] === true,
                })
            } catch (error) {
                if (
                    !active ||
                    controller.signal.aborted ||
                    isRequestCancelled(error)
                ) {
                    return
                }

                setConfiguration({
                    status: 'error',
                    available: false,
                })
            }
        }

        loadConfiguration()

        return () => {
            active = false
            controller.abort()
        }
    }, [
        mode,
        settings.configurationField,
        configurationVersion,
        tokenAvailable,
    ])


    /* =====================================================
       8. RETRY CONFIGURATION
    ===================================================== */

    function retryConfiguration() {
        if (requestRef.current) {
            return
        }

        setConfiguration({
            status: 'loading',
            available: false,
        })

        setConfigurationVersion(
            (previous) => previous + 1
        )
    }


    /* =====================================================
       9. EXPLICIT USER ACTION

       Never perform confirmation or unsubscribe
       automatically when the page loads.
    ===================================================== */

    async function handleAction(event) {
        event.preventDefault()

        if (
            requestRef.current ||
            !configuration.available ||
            actionState.status === 'success' ||
            actionState.status === 'invalid'
        ) {
            return
        }

        const token =
            tokenRef.current

        if (!isValidNewsletterToken(token)) {
            setActionState({
                status: 'invalid',

                message:
                    settings.invalidMessage,
            })

            return
        }

        const controller =
            new AbortController()

        requestRef.current = controller

        setActionState({
            status: 'submitting',
            message: null,
        })

        try {
            const response =
                await settings.operation(
                    token,
                    {
                        signal:
                            controller.signal,
                    }
                )

            if (
                controller.signal.aborted ||
                !mountedRef.current
            ) {
                return
            }

            const accepted =
                mode === 'confirm'
                    ? response?.confirmed === true
                    : response?.accepted === true

            if (!accepted) {
                throw new Error(
                    'Invalid newsletter response.'
                )
            }

            tokenRef.current = null

            setActionState({
                status: 'success',

                message:
                    settings.successMessage,
            })
        } catch (error) {
            if (
                controller.signal.aborted ||
                !mountedRef.current ||
                isRequestCancelled(error)
            ) {
                return
            }

            const normalized =
                getActionError(
                    error,
                    settings
                )

            if (normalized.terminal) {
                tokenRef.current = null
            }

            setActionState({
                status:
                    normalized.terminal
                        ? 'invalid'
                        : 'error',

                message:
                    normalized.message,
            })
        } finally {
            if (
                requestRef.current === controller
            ) {
                requestRef.current = null
            }
        }
    }


    /* =====================================================
       10. ACCESSIBLE RESULT FOCUS
    ===================================================== */

    useEffect(() => {
        if (
            actionState.status === 'success' ||
            actionState.status === 'invalid'
        ) {
            headingRef.current?.focus()
        }
    }, [actionState.status])


    /* =====================================================
       11. DERIVED PRESENTATION STATE
    ===================================================== */

    const isSuccess =
        actionState.status === 'success'

    const isInvalid =
        !tokenAvailable ||
        actionState.status === 'invalid'

    const isSubmitting =
        actionState.status === 'submitting'

    const isLoading =
        configuration.status === 'loading'

    const isUnavailable =
        !isLoading &&
        !configuration.available

    const ActionIcon =
        settings.icon

    const heading =
        isSuccess
            ? settings.successTitle
            : isInvalid
                ? settings.invalidTitle
                : settings.title


    /* =====================================================
       12. PAGE RENDER
    ===================================================== */

    return (
        <section
            className="sue-newsletter-action sue-v2-letter"
            aria-labelledby="newsletter-action-heading"
        >
            <div className="sue-v2-letter-spread">
                <div className="sue-v2-letter-photo" aria-hidden="true" />
                <div className="sue-newsletter-action-card">

                    <div
                        className={[
                            'sue-newsletter-action-icon',

                            isSuccess
                                ? 'is-success'
                                : '',

                            isInvalid
                                ? 'is-invalid'
                                : '',
                        ].filter(Boolean).join(' ')}
                        aria-hidden="true"
                    >
                        {isSuccess ? (
                            <CheckCircle2 />
                        ) : isInvalid ? (
                            <CircleAlert />
                        ) : (
                            <ActionIcon />
                        )}
                    </div>

                    <span className="sue-newsletter-action-eyebrow">
                        {settings.eyebrow}
                    </span>

                    <h1
                        ref={headingRef}
                        id="newsletter-action-heading"
                        tabIndex={-1}
                    >
                        {heading}
                    </h1>

                    {isSuccess ? (
                        <div
                            className="sue-newsletter-action-result"
                            role="status"
                        >
                            <p>
                                {settings.successMessage}
                            </p>

                            {mode === 'confirm' && (
                                <p>
                                    Thank you for joining
                                    our community.
                                </p>
                            )}
                        </div>
                    ) : isInvalid ? (
                        <div
                            className="sue-newsletter-action-result"
                            role="alert"
                        >
                            <p>
                                {settings.invalidMessage}
                            </p>
                        </div>
                    ) : (
                        <>
                            <p className="sue-newsletter-action-description">
                                {settings.description}
                            </p>

                            {isLoading ? (
                                <div
                                    className="sue-newsletter-action-loading"
                                    role="status"
                                >
                                    <LoaderCircle
                                        className="sue-newsletter-action-spinner"
                                        aria-hidden="true"
                                    />

                                    Checking newsletter settings...
                                </div>
                            ) : isUnavailable ? (
                                <div
                                    className="sue-newsletter-action-notice"
                                    role="alert"
                                >
                                    <CircleAlert
                                        aria-hidden="true"
                                    />

                                    <div>
                                        <p>
                                            {settings.unavailableMessage}
                                        </p>

                                        <button
                                            type="button"
                                            className="sue-newsletter-action-text-button"
                                            onClick={
                                                retryConfiguration
                                            }
                                        >
                                            <RefreshCw
                                                aria-hidden="true"
                                            />

                                            Try Again
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <form
                                    className="sue-newsletter-action-form"
                                    onSubmit={handleAction}
                                    aria-busy={isSubmitting}
                                >
                                    {mode === 'unsubscribe' && (
                                        <p className="sue-newsletter-action-note">
                                            This affects newsletter
                                            emails only. It does not
                                            delete your customer
                                            account or cancel orders.
                                        </p>
                                    )}

                                    {actionState.status === 'error' && (
                                        <div
                                            className="sue-newsletter-action-error"
                                            role="alert"
                                        >
                                            <CircleAlert
                                                aria-hidden="true"
                                            />

                                            <span>
                                                {actionState.message}
                                            </span>
                                        </div>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="sue-newsletter-action-button"
                                    >
                                        {isSubmitting ? (
                                            <LoaderCircle
                                                className="sue-newsletter-action-spinner"
                                                aria-hidden="true"
                                            />
                                        ) : (
                                            <Mail
                                                aria-hidden="true"
                                            />
                                        )}

                                        <span>
                                            {isSubmitting
                                                ? settings.submittingLabel
                                                : settings.buttonLabel}
                                        </span>
                                    </button>
                                </form>
                            )}
                        </>
                    )}

                    <div className="sue-newsletter-action-links">
                        <Link to="/">
                            <ArrowLeft aria-hidden="true" />
                            Back to Home
                        </Link>

                        <Link to="/contact">
                            Contact Support
                        </Link>
                    </div>

                    <div className="sue-newsletter-action-privacy">
                        <Link to="/privacy-policy">
                            Privacy Policy
                        </Link>
                    </div>

                </div>
            </div>
        </section>
    )
}


/* =========================================================
   13. SHARED PAGE EXPORT
========================================================= */

export default function NewsletterActionPage({
    mode,
}) {
    const settings =
        PAGE_SETTINGS[mode]

    if (!settings) {
        return (
            <section className="sue-newsletter-action">
                <div className="sue-newsletter-action-card">
                    <h1>Page Unavailable</h1>

                    <Link to="/">
                        Back to Home
                    </Link>
                </div>
            </section>
        )
    }

    return (
        <NewsletterActionContent
            key={mode}
            mode={mode}
            settings={settings}
        />
    )
}
