/* =========================================================
   SUE - Books, Wellness & Growth
   Newsletter Application Bootstrap

   File:
   src/modules/newsletter/newsletter.bootstrap.js
========================================================= */

import {
    createHash,
} from 'node:crypto';

import {
    getPrivacyPolicyContent,
} from '../content/content.service.js';

import {
    initializeNewsletterIntegration,
    disableNewsletterIntegration,
    getNewsletterIntegrationStatus,
} from './newsletter.integration.js';


/* =========================================================
   1. BOOTSTRAP CONSTANTS
========================================================= */

export const NEWSLETTER_BOOTSTRAP_LIMITS =
    Object.freeze({
        DEFAULT_CONFIRMATION_TTL_SECONDS:
            86400,

        MAX_CONFIRMATION_TTL_SECONDS:
            604800,

        MAX_PRIVACY_VERSION_LENGTH:
            50,
    });


/* =========================================================
   2. BOOTSTRAP STATE
========================================================= */

let bootstrapState = Object.freeze({
    initialized: false,

    enabled: false,

    consentPersistenceReady: false,

    emailProviderReady: false,

    frontendOriginReady: false,
});


/* =========================================================
   3. OPTIONS VALIDATION
========================================================= */

function assertBootstrapOptions(options) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw new TypeError(
            'Invalid newsletter bootstrap options.',
        );
    }
}


function normalizeOptionalCallback(
    value,
    name,
) {
    if (
        value === undefined
        || value === null
    ) {
        return null;
    }

    if (typeof value !== 'function') {
        throw new TypeError(
            `${name} must be a function.`,
        );
    }

    return value;
}


/* =========================================================
   4. CONFIRMATION EXPIRY
========================================================= */

function normalizeConfirmationTtlSeconds(value) {
    const ttl =
        value ??
        NEWSLETTER_BOOTSTRAP_LIMITS
            .DEFAULT_CONFIRMATION_TTL_SECONDS;

    if (
        !Number.isSafeInteger(ttl)
        || ttl < 300
        || ttl >
            NEWSLETTER_BOOTSTRAP_LIMITS
                .MAX_CONFIRMATION_TTL_SECONDS
    ) {
        throw new RangeError(
            'Invalid newsletter confirmation expiry.',
        );
    }

    return ttl;
}


/* =========================================================
   5. PRIVACY POLICY VERSION VALIDATION
========================================================= */

export function isValidNewsletterPolicyVersion(value) {
    return (
        typeof value === 'string'
        && /^[a-zA-Z0-9._-]{1,50}$/u.test(value)
    );
}


/* =========================================================
   6. CANONICAL CONTENT SERIALIZATION

   Produces a stable representation of published policy
   content independently of object property ordering.
========================================================= */

function canonicalizeContent(value) {
    if (value === null) {
        return null;
    }

    if (Array.isArray(value)) {
        return value.map(
            canonicalizeContent,
        );
    }

    if (typeof value === 'object') {
        return Object.fromEntries(
            Object.keys(value)
                .sort()
                .map((key) => [
                    key,
                    canonicalizeContent(value[key]),
                ]),
        );
    }

    return value;
}


/* =========================================================
   7. PRIVACY POLICY FINGERPRINT

   Fallback version derived from published policy content.

   A 192-bit truncated SHA256 fingerprint fits within the
   existing 50-character privacy policy version column.
========================================================= */

export function createNewsletterPolicyFingerprint(
    content,
) {
    if (
        content === undefined
        || content === null
    ) {
        throw new TypeError(
            'Published privacy policy content is required.',
        );
    }

    const serialized =
        JSON.stringify(
            canonicalizeContent(content),
        );

    if (
        typeof serialized !== 'string'
        || serialized.length === 0
    ) {
        throw new TypeError(
            'Privacy policy content cannot be serialized.',
        );
    }

    return (
        'p-' +
        createHash('sha256')
            .update(serialized, 'utf8')
            .digest('hex')
            .slice(0, 48)
    );
}


/* =========================================================
   8. PUBLISHED PRIVACY POLICY ADAPTER

   Uses the existing Content service.

   Draft documents and frontend mock content must never
   establish newsletter consent.
========================================================= */

export async function loadNewsletterPublishedPrivacyPolicy() {
    const document =
        await getPrivacyPolicyContent();

    if (
        !document
        || document.isLegalPage !== true
        || document.published === false
        || document.isMock === true
        || document.isPreview === true
        || document.content === undefined
        || document.content === null
    ) {
        return null;
    }

    const content =
        document.content;

    if (
        typeof content === 'string'
        && content.trim().length === 0
    ) {
        return null;
    }

    if (
        Array.isArray(content)
        && content.length === 0
    ) {
        return null;
    }

    if (
        typeof content === 'object'
        && Object.keys(content).length === 0
    ) {
        return null;
    }

    const version =
        createNewsletterPolicyFingerprint(content);

    if (
        !isValidNewsletterPolicyVersion(version)
    ) {
        return null;
    }

    return Object.freeze({
        published: true,

        version,

        path: '/privacy-policy',
    });
}


/* =========================================================
   9. EMAIL TRANSPORT ADAPTER

   An actual transport must be supplied by trusted
   application startup code.

   No simulated email delivery is permitted.
========================================================= */

export function createNewsletterEmailTransportAdapter(
    sendEmail,
) {
    const transport =
        normalizeOptionalCallback(
            sendEmail,
            'sendEmail',
        );

    if (!transport) {
        return null;
    }

    return async function sendNewsletterEmail(message) {
        if (
            !message
            || typeof message !== 'object'
            || typeof message.to !== 'string'
            || typeof message.subject !== 'string'
            || typeof message.text !== 'string'
            || typeof message.html !== 'string'
            || ![
                'newsletter_confirmation',
                'newsletter_welcome',
            ].includes(message.type)
        ) {
            return {
                accepted: false,
            };
        }

        try {
            const result =
                await transport({
                    type: message.type,

                    to: message.to,

                    subject: message.subject,

                    text: message.text,

                    html: message.html,
                });

            return {
                accepted:
                    result?.accepted === true,
            };
        } catch {
            return {
                accepted: false,
            };
        }
    };
}


/* =========================================================
   10. APPLICATION BOOTSTRAP

   This function must be called from trusted startup code.

   Consent persistence readiness must be established
   after database schema initialization.

   Administrative routes remain disabled.
========================================================= */

export function bootstrapNewsletterModule(
    options = {},
) {
    assertBootstrapOptions(options);

    const enabled =
        options.enabled === true;

    const consentPersistenceReady =
        options.consentPersistenceReady === true;

    const confirmationTtlSeconds =
        normalizeConfirmationTtlSeconds(
            options.confirmationTtlSeconds,
        );

    const sendEmail =
        createNewsletterEmailTransportAdapter(
            options.sendEmail,
        );

    const onDeliveryFailure =
        normalizeOptionalCallback(
            options.onDeliveryFailure,
            'onDeliveryFailure',
        );

    const frontendOrigin =
        options.frontendOrigin || null;

    const integrationStatus =
        initializeNewsletterIntegration({
            enabled,

            consentPersistenceReady,

            confirmationTtlSeconds,

            frontendOrigin,

            loadPublishedPrivacyPolicy:
                loadNewsletterPublishedPrivacyPolicy,

            sendEmail,

            onDeliveryFailure,

            authorizeAdministrator:
                null,
        });

    bootstrapState = Object.freeze({
        initialized: true,

        enabled,

        consentPersistenceReady,

        emailProviderReady:
            integrationStatus.emailProviderReady === true,

        frontendOriginReady:
            Boolean(integrationStatus.frontendOrigin),
    });

    return getNewsletterBootstrapStatus();
}


/* =========================================================
   11. BOOTSTRAP STATUS

   Never expose credentials, raw tokens, email addresses
   or transport configuration.
========================================================= */

export function getNewsletterBootstrapStatus() {
    const integration =
        getNewsletterIntegrationStatus();

    return {
        ...bootstrapState,

        privacyProviderConfigured:
            integration.privacyProviderReady === true,

        administrationReady:
            false,

        service: {
            ...integration.service,
        },
    };
}


/* =========================================================
   12. SHUTDOWN
========================================================= */

export function shutdownNewsletterModule() {
    disableNewsletterIntegration();

    bootstrapState = Object.freeze({
        initialized: false,

        enabled: false,

        consentPersistenceReady: false,

        emailProviderReady: false,

        frontendOriginReady: false,
    });

    return getNewsletterBootstrapStatus();
}


/* =========================================================
   13. PUBLIC EXPORTS
========================================================= */

export const newsletterBootstrap =
    Object.freeze({
        bootstrapNewsletterModule,

        shutdownNewsletterModule,

        getNewsletterBootstrapStatus,

        loadNewsletterPublishedPrivacyPolicy,

        createNewsletterPolicyFingerprint,

        isValidNewsletterPolicyVersion,

        createNewsletterEmailTransportAdapter,
    });

export default newsletterBootstrap;
