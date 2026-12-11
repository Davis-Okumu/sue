// NEWSLETTER_WELCOME_RECOVERY_V1
import {
    recordNewsletterWelcomeAttempt,
    recordNewsletterWelcomeResult,
} from './newsletter.token-recovery.js';

import {
    getNewsletterTokenSecurityStatus,
} from './newsletter.token-security.js';

import {
    configureNewsletterService,
    getNewsletterServiceAvailability,
    isValidNewsletterToken,
} from './newsletter.service.js';

import {
    requestNewsletterSubscriptionWithConsent,
    confirmNewsletterSubscriptionWithConsent,
    isNewsletterSubscriberEligible,
} from './newsletter.repository.js';


/* =========================================================
   1. INTEGRATION CONSTANTS
========================================================= */

export const NEWSLETTER_INTEGRATION_LIMITS =
    Object.freeze({
        DEFAULT_CONFIRMATION_TTL_SECONDS: 86400,

        MIN_CONFIRMATION_TTL_SECONDS: 300,

        MAX_CONFIRMATION_TTL_SECONDS: 604800,

        MAX_URL_LENGTH: 2048,

        MAX_EMAIL_LENGTH: 254,

        MAX_NAME_LENGTH: 255,
    });


export const NEWSLETTER_NOTIFICATION_TYPES =
    Object.freeze({
        CONFIRMATION: 'newsletter_confirmation',

        WELCOME: 'newsletter_welcome',
    });


export const NEWSLETTER_PUBLIC_PATHS =
    Object.freeze({
        CONFIRMATION: '/newsletter/confirm',

        UNSUBSCRIBE: '/newsletter/unsubscribe',

        PRIVACY_POLICY: '/privacy-policy',
    });


const LIMITS =
    NEWSLETTER_INTEGRATION_LIMITS;


const PATHS =
    NEWSLETTER_PUBLIC_PATHS;


const TYPES =
    NEWSLETTER_NOTIFICATION_TYPES;


/* =========================================================
   2. INTEGRATION STATE
========================================================= */

let integrationState = Object.freeze({
    configured: false,

    enabled: false,

    frontendOrigin: null,

    confirmationTtlSeconds:
        LIMITS.DEFAULT_CONFIRMATION_TTL_SECONDS,

    privacyProviderReady: false,

    emailProviderReady: false,

    administrationReady: false,
});


/* =========================================================
   3. TRUSTED CONFIGURATION VALIDATION
========================================================= */

function assertOptions(options) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw new TypeError(
            'Invalid newsletter integration options.',
        );
    }
}


function normalizeFrontendOrigin(value) {
    if (
        typeof value !== 'string'
        || value.length > LIMITS.MAX_URL_LENGTH
    ) {
        throw new TypeError(
            'Invalid newsletter frontend origin.',
        );
    }

    const url = new URL(value);

    const localDevelopment =
        process.env.NODE_ENV !== 'production'
        && (
            url.hostname === 'localhost'
            || url.hostname === '127.0.0.1'
            || url.hostname === '[::1]'
        );

    if (
        url.protocol !== 'https:'
        && !(
            localDevelopment
            && url.protocol === 'http:'
        )
    ) {
        throw new TypeError(
            'Newsletter links require HTTPS.',
        );
    }

    if (
        url.username
        || url.password
        || url.search
        || url.hash
        || url.pathname !== '/'
    ) {
        throw new TypeError(
            'Newsletter frontend origin must be an origin only.',
        );
    }

    return url.origin;
}


function normalizeConfirmationTtl(value) {
    const ttl =
        value
        ?? LIMITS.DEFAULT_CONFIRMATION_TTL_SECONDS;

    if (
        !Number.isSafeInteger(ttl)
        || ttl < LIMITS.MIN_CONFIRMATION_TTL_SECONDS
        || ttl > LIMITS.MAX_CONFIRMATION_TTL_SECONDS
    ) {
        throw new TypeError(
            'Invalid newsletter confirmation lifetime.',
        );
    }

    return ttl;
}


function normalizeCallback(value, name) {
    if (value === undefined || value === null) {
        return null;
    }

    if (typeof value !== 'function') {
        throw new TypeError(
            `Invalid newsletter integration callback: ${name}.`,
        );
    }

    return value;
}


/* =========================================================
   4. SECURE PUBLIC LINK GENERATION

   Tokens are placed in URL fragments to avoid sending
   them automatically in HTTP request URLs.

   The frontend must extract the token and submit it
   explicitly through the relevant POST endpoint.
========================================================= */

function createNewsletterPublicLink(
    origin,
    path,
    token,
) {
    if (!isValidNewsletterToken(token)) {
        throw new TypeError(
            'Invalid newsletter link token.',
        );
    }

    const url = new URL(path, origin);

    url.hash = new URLSearchParams({
        token,
    }).toString();

    return url.toString();
}


export function createNewsletterConfirmationLink(
    token,
    origin = integrationState.frontendOrigin,
) {
    return createNewsletterPublicLink(
        normalizeFrontendOrigin(origin),
        PATHS.CONFIRMATION,
        token,
    );
}


export function createNewsletterUnsubscribeLink(
    token,
    origin = integrationState.frontendOrigin,
) {
    return createNewsletterPublicLink(
        normalizeFrontendOrigin(origin),
        PATHS.UNSUBSCRIBE,
        token,
    );
}


/* =========================================================
   5. EMAIL CONTENT NORMALIZATION
========================================================= */

function normalizeRecipientEmail(value) {
    if (
        typeof value !== 'string'
        || value.length > LIMITS.MAX_EMAIL_LENGTH
        || /[\r\n\u0000]/u.test(value)
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value)
    ) {
        throw new TypeError(
            'Invalid newsletter recipient.',
        );
    }

    return value.trim().toLowerCase();
}


function normalizeRecipientName(value) {
    if (value === null || value === undefined) {
        return null;
    }

    if (
        typeof value !== 'string'
        || value.length > LIMITS.MAX_NAME_LENGTH
        || /[\r\n\u0000]/u.test(value)
    ) {
        throw new TypeError(
            'Invalid newsletter recipient name.',
        );
    }

    return value.trim() || null;
}


function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');
}


/* =========================================================
   6. CONFIRMATION EMAIL TEMPLATE
========================================================= */

export function createNewsletterConfirmationEmail(
    input,
    options = {},
) {
    const email =
        normalizeRecipientEmail(input.email);

    const name =
        normalizeRecipientName(input.name);

    const confirmationUrl =
        createNewsletterConfirmationLink(
            input.token,
            options.frontendOrigin,
        );

    const ttl =
        normalizeConfirmationTtl(
            input.expiresInSeconds,
        );

    const hours =
        Math.ceil(ttl / 3600);

    const greeting =
        name
            ? `Hello ${name},`
            : 'Hello,';

    const subject =
        'Confirm your SUE newsletter subscription';

    const text = [
        greeting,

        '',

        'Thank you for your interest in the SUE newsletter.',

        'Please confirm your email address using the following link:',

        '',

        confirmationUrl,

        '',

        `This link expires within ${hours} hour(s).`,

        'If you did not request this subscription, you can ignore this email.',

        '',

        'The SUE Team',
    ].join('\n');

    const html = `
        <!DOCTYPE html>
        <html lang="en">
            <body>
                <h2>Confirm your subscription</h2>

                <p>${escapeHtml(greeting)}</p>

                <p>
                    Thank you for your interest in
                    the SUE newsletter.
                </p>

                <p>
                    Please confirm your email address.
                </p>

                <p>
                    <a href="${escapeHtml(confirmationUrl)}">
                        Confirm subscription
                    </a>
                </p>

                <p>
                    This link expires within
                    ${hours} hour(s).
                </p>

                <p>
                    If you did not request this
                    subscription, ignore this email.
                </p>

                <p>The SUE Team</p>
            </body>
        </html>
    `;

    return {
        type: TYPES.CONFIRMATION,

        to: email,

        subject,

        text,

        html,
    };
}


/* =========================================================
   7. WELCOME EMAIL TEMPLATE
========================================================= */

export function createNewsletterWelcomeEmail(
    input,
    options = {},
) {
    const email =
        normalizeRecipientEmail(input.email);

    const name =
        normalizeRecipientName(input.name);

    const unsubscribeUrl =
        createNewsletterUnsubscribeLink(
            input.unsubscribeToken,
            options.frontendOrigin,
        );

    const greeting =
        name
            ? `Hello ${name},`
            : 'Hello,';

    const subject =
        'Welcome to the SUE newsletter';

    const text = [
        greeting,

        '',

        'Your newsletter subscription has been confirmed.',

        'You can now receive updates from SUE.',

        '',

        'You can unsubscribe at any time:',

        unsubscribeUrl,

        '',

        'The SUE Team',
    ].join('\n');

    const html = `
        <!DOCTYPE html>
        <html lang="en">
            <body>
                <h2>Welcome to SUE</h2>

                <p>${escapeHtml(greeting)}</p>

                <p>
                    Your newsletter subscription
                    has been confirmed.
                </p>

                <p>
                    Thank you for subscribing.
                </p>

                <p>
                    You can
                    <a href="${escapeHtml(unsubscribeUrl)}">
                        unsubscribe
                    </a>
                    at any time.
                </p>

                <p>The SUE Team</p>
            </body>
        </html>
    `;

    return {
        type: TYPES.WELCOME,

        to: email,

        subject,

        text,

        html,
    };
}


/* =========================================================
   8. PUBLISHED PRIVACY POLICY ADAPTER

   The injected provider must retrieve authoritative,
   published legal content from the Content module.

   Expected response:
   {
       published: true,
       version: '1.0'
   }
========================================================= */

export function createNewsletterPrivacyProvider(
    loadPublishedPrivacyPolicy,
) {
    const provider =
        normalizeCallback(
            loadPublishedPrivacyPolicy,
            'loadPublishedPrivacyPolicy',
        );

    if (!provider) {
        return null;
    }

    return async function getPrivacyPolicy() {
        const policy =
            await provider({
                refresh: true,
            });

        if (
            !policy
            || policy.published !== true
            || typeof policy.version !== 'string'
            || !/^[a-zA-Z0-9._-]{1,50}$/u.test(
                policy.version,
            )
        ) {
            return null;
        }

        return {
            published: true,

            version: policy.version,

            path: PATHS.PRIVACY_POLICY,
        };
    };
}


/* =========================================================
   9. EMAIL TRANSPORT ADAPTER

   Provider contract:
   sendEmail(message) => { accepted: true }

   A provider must not report accepted unless it has
   actually accepted the email for delivery.
========================================================= */

async function deliverNewsletterEmail(
    sendEmail,
    message,
) {
    try {
        const result =
            await sendEmail(message);

        if (result?.accepted !== true) {
            return {
                accepted: false,
            };
        }

        return {
            accepted: true,
        };
    } catch {
        /*
         * Do not expose provider credentials,
         * raw tokens or recipient information.
         */

        return {
            accepted: false,
        };
    }
}


/* =========================================================
   10. CONFIRMATION EMAIL ADAPTER
========================================================= */

export function createNewsletterConfirmationSender(
    options,
) {
    assertOptions(options);

    const sendEmail =
        normalizeCallback(
            options.sendEmail,
            'sendEmail',
        );

    if (!sendEmail) {
        return null;
    }

    const frontendOrigin =
        normalizeFrontendOrigin(
            options.frontendOrigin,
        );

    return async function sendConfirmationEmail(
        input,
    ) {
        const message =
            createNewsletterConfirmationEmail(
                input,
                {
                    frontendOrigin,
                },
            );

        return deliverNewsletterEmail(
            sendEmail,
            message,
        );
    };
}


/* =========================================================
   11. CONSENT PERSISTENCE ADAPTER
========================================================= */

export async function persistNewsletterSubscription(
    input,
) {
    return requestNewsletterSubscriptionWithConsent(
        input,
    );
}


/* =========================================================
   12. CONFIRMATION AND WELCOME DELIVERY

   Database confirmation is authoritative.

   Welcome email failure does not undo a valid
   subscription confirmation.
========================================================= */

export function createNewsletterConfirmationHandler(
    options,
) {
    assertOptions(options);

    const sendEmail =
        normalizeCallback(
            options.sendEmail,
            'sendEmail',
        );

    const onDeliveryFailure =
        normalizeCallback(
            options.onDeliveryFailure,
            'onDeliveryFailure',
        );

    if (
        !sendEmail
        || !getNewsletterTokenSecurityStatus().available
    ) {
        return null;
    }

    const frontendOrigin =
        normalizeFrontendOrigin(
            options.frontendOrigin,
        );

    return async function confirmSubscription(
        input,
    ) {
        if (
            !isValidNewsletterToken(
                input.unsubscribeToken,
            )
        ) {
            throw new TypeError(
                'Invalid unsubscribe token.',
            );
        }

        const result =
            await confirmNewsletterSubscriptionWithConsent({
                confirmationTokenHash:
                    input.confirmationTokenHash,

                unsubscribeTokenHash:
                    input.unsubscribeTokenHash,

                unsubscribeToken:
                    input.unsubscribeToken,
            });

        if (result?.confirmed !== true) {
            return {
                confirmed: false,
            };
        }

        const subscriber =
            result.subscriber;

        if (!subscriber?.id) {
            throw new Error(
                'Invalid confirmed subscriber result.',
            );
        }

        let welcomeEmailAccepted = false;

        try {
            const eligible =
                await isNewsletterSubscriberEligible(
                    subscriber.id,
                );

            const attempt = eligible
                ? await recordNewsletterWelcomeAttempt({
                    subscriberId:
                        String(subscriber.id),

                    tokenHash:
                        input.unsubscribeTokenHash,
                })
                : {
                    recorded: false,
                };

            if (eligible && attempt.recorded === true) {
                const message =
                    createNewsletterWelcomeEmail(
                        {
                            email: subscriber.email,

                            name: subscriber.name,

                            unsubscribeToken:
                                input.unsubscribeToken,
                        },
                        {
                            frontendOrigin,
                        },
                    );

                const delivery =
                    await deliverNewsletterEmail(
                        sendEmail,
                        message,
                    );

                welcomeEmailAccepted =
                    delivery.accepted === true;

                try {
                    await recordNewsletterWelcomeResult({
                        subscriberId:
                            String(subscriber.id),

                        tokenHash:
                            input.unsubscribeTokenHash,

                        accepted:
                            welcomeEmailAccepted,
                    });
                } catch {
                    /*
                     * The subscription has already committed.
                     * Leave unresolved recovery state available
                     * for later reconciliation.
                     */
                }
            }
        } catch {
            welcomeEmailAccepted = false;
        }

        if (
            !welcomeEmailAccepted
            && onDeliveryFailure
        ) {
            try {
                await onDeliveryFailure({
                    type: TYPES.WELCOME,

                    subscriberId:
                        String(subscriber.id),

                    code:
                        'NEWSLETTER_WELCOME_DELIVERY_FAILED',
                });
            } catch {
                /*
                 * Reporting failure must not undo
                 * an already committed confirmation.
                 */
            }
        }

        return {
            confirmed: true,

            welcomeEmailAccepted,
        };
    };
}


/* =========================================================
   13. ADMINISTRATIVE AUTHORIZATION ADAPTER

   No administrative access is granted unless a
   trusted authorization provider is registered.
========================================================= */

export function createNewsletterAuthorizationProvider(
    authorizeAdministrator,
) {
    const authorize =
        normalizeCallback(
            authorizeAdministrator,
            'authorizeAdministrator',
        );

    if (!authorize) {
        return null;
    }

    return async function authorizeNewsletterOperation(
        input,
    ) {
        if (
            !input?.context
            || ![
                'newsletter.read',
                'newsletter.manage',
            ].includes(input.permission)
        ) {
            return false;
        }

        return (
            await authorize({
                context: input.context,

                permission: input.permission,
            })
        ) === true;
    };
}


/* =========================================================
   14. INTEGRATION INITIALIZATION

   Call from trusted application startup code only.

   Never call this function from an HTTP controller.
========================================================= */

export function initializeNewsletterIntegration(
    options = {},
) {
    assertOptions(options);

    const enabled =
        options.enabled === true;

    const confirmationTtlSeconds =
        normalizeConfirmationTtl(
            options.confirmationTtlSeconds,
        );

    const frontendOrigin =
        options.frontendOrigin
            ? normalizeFrontendOrigin(
                options.frontendOrigin,
            )
            : null;

    const privacyProvider =
        createNewsletterPrivacyProvider(
            options.loadPublishedPrivacyPolicy,
        );

    const emailProvider =
        normalizeCallback(
            options.sendEmail,
            'sendEmail',
        );

    const authorizationProvider =
        createNewsletterAuthorizationProvider(
            options.authorizeAdministrator,
        );

    const emailReady =
        Boolean(
            emailProvider
            && frontendOrigin,
        );

    const confirmationSender =
        emailReady
            ? createNewsletterConfirmationSender({
                sendEmail: emailProvider,

                frontendOrigin,
            })
            : null;

    const confirmationHandler =
        emailReady
            ? createNewsletterConfirmationHandler({
                sendEmail: emailProvider,

                frontendOrigin,

                onDeliveryFailure:
                    options.onDeliveryFailure,
            })
            : null;

    configureNewsletterService({
        enabled,

        confirmationTtlSeconds,

        consentPersistenceReady:
            options.consentPersistenceReady === true,

        getPrivacyPolicy:
            privacyProvider,

        requestSubscriptionWithConsent:
            persistNewsletterSubscription,

        sendConfirmationEmail:
            confirmationSender,

        confirmSubscription:
            confirmationHandler,

        authorizeAdministrator:
            authorizationProvider,
    });

    integrationState = Object.freeze({
        configured: true,

        enabled,

        frontendOrigin,

        confirmationTtlSeconds,

        privacyProviderReady:
            Boolean(privacyProvider),

        emailProviderReady:
            emailReady,

        administrationReady:
            Boolean(authorizationProvider),
    });

    return getNewsletterIntegrationStatus();
}


/* =========================================================
   15. INTEGRATION STATUS

   Never include credentials, tokens or personal data.
========================================================= */

export function getNewsletterIntegrationStatus() {
    return {
        ...integrationState,

        service:
            getNewsletterServiceAvailability(),
    };
}


/* =========================================================
   16. SAFE INTEGRATION DISABLE
========================================================= */

export function disableNewsletterIntegration() {
    return initializeNewsletterIntegration({
        enabled: false,

        consentPersistenceReady: false,
    });
}


/* =========================================================
   17. PUBLIC EXPORTS
========================================================= */

export const newsletterIntegration =
    Object.freeze({
        initializeNewsletterIntegration,

        disableNewsletterIntegration,

        getNewsletterIntegrationStatus,

        createNewsletterConfirmationLink,

        createNewsletterUnsubscribeLink,

        createNewsletterConfirmationEmail,

        createNewsletterWelcomeEmail,

        createNewsletterPrivacyProvider,

        createNewsletterConfirmationSender,

        createNewsletterConfirmationHandler,

        createNewsletterAuthorizationProvider,

        persistNewsletterSubscription,
    });


export default newsletterIntegration;
