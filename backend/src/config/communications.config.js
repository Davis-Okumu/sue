/* =========================================================
   SUE - Communications Configuration

   File:
   src/config/communications.config.js
========================================================= */

import {
    newsletterConfig,
} from './env.js';


/* =========================================================
   1. CONFIGURATION ERROR
========================================================= */

export class CommunicationsConfigurationError
    extends Error {
    constructor(message) {
        super(message);

        this.name =
            'CommunicationsConfigurationError';

        this.code =
            'COMMUNICATIONS_CONFIGURATION_INVALID';
    }
}


/* =========================================================
   2. ENVIRONMENT READERS
========================================================= */

function readString(
    environment,
    name,
    fallback = '',
) {
    const value =
        environment[name];

    if (
        value === undefined
        || value === null
    ) {
        return fallback;
    }

    return String(value).trim();
}


function readBoolean(
    environment,
    name,
    fallback = false,
) {
    const value =
        readString(
            environment,
            name,
        ).toLowerCase();

    if (value === '') {
        return fallback;
    }

    if (value === 'true') {
        return true;
    }

    if (value === 'false') {
        return false;
    }

    throw new CommunicationsConfigurationError(
        `${name} must be true or false.`,
    );
}


function readInteger(
    environment,
    name,
    {
        fallback,
        minimum,
        maximum,
    },
) {
    const raw =
        readString(
            environment,
            name,
        );

    if (!raw) {
        return fallback;
    }

    if (!/^[0-9]+$/u.test(raw)) {
        throw new CommunicationsConfigurationError(
            `${name} must be an integer.`,
        );
    }

    const value = Number(raw);

    if (
        !Number.isSafeInteger(value)
        || value < minimum
        || value > maximum
    ) {
        throw new CommunicationsConfigurationError(
            `${name} is outside its permitted range.`,
        );
    }

    return value;
}


function requireString(
    environment,
    name,
) {
    const value =
        readString(environment, name);

    if (!value) {
        throw new CommunicationsConfigurationError(
            `${name} is required.`,
        );
    }

    return value;
}


/* =========================================================
   3. FRONTEND ORIGIN
========================================================= */

function normalizeFrontendOrigin(
    value,
    production,
) {
    let url;

    try {
        url = new URL(value);
    } catch {
        throw new CommunicationsConfigurationError(
            'Invalid newsletter frontend origin.',
        );
    }

    const localDevelopment =
        !production
        && url.protocol === 'http:'
        && [
            'localhost',
            '127.0.0.1',
            '[::1]',
        ].includes(url.hostname);

    if (
        (
            url.protocol !== 'https:'
            && !localDevelopment
        )
        || url.username
        || url.password
        || url.pathname !== '/'
        || url.search
        || url.hash
    ) {
        throw new CommunicationsConfigurationError(
            'Newsletter frontend origin is not permitted.',
        );
    }

    return url.origin;
}


/* =========================================================
   4. EMAIL CONFIGURATION
========================================================= */

function loadEmailConfiguration(environment) {
    const enabled =
        readBoolean(
            environment,
            'EMAIL_ENABLED',
        );

    if (!enabled) {
        return Object.freeze({
            enabled: false,
            provider: null,
            providerOptions: null,
        });
    }

    const provider =
        readString(
            environment,
            'EMAIL_PROVIDER',
            'resend',
        ).toLowerCase();

    if (provider !== 'resend') {
        throw new CommunicationsConfigurationError(
            'Unsupported email provider.',
        );
    }

    return Object.freeze({
        enabled: true,

        provider,

        providerOptions: Object.freeze({
            apiKey:
                requireString(
                    environment,
                    'RESEND_API_KEY',
                ),

            from:
                requireString(
                    environment,
                    'EMAIL_FROM',
                ),

            timeoutMs:
                readInteger(
                    environment,
                    'EMAIL_TIMEOUT_MS',
                    {
                        fallback: 15000,
                        minimum: 1000,
                        maximum: 60000,
                    },
                ),
        }),
    });
}


/* =========================================================
   5. TOKEN ENCRYPTION KEY REGISTRY
========================================================= */

function loadTokenSecurityConfiguration(
    environment,
) {
    const enabled =
        readBoolean(
            environment,
            'NEWSLETTER_TOKEN_SECURITY_ENABLED',
        );

    if (!enabled) {
        return Object.freeze({
            enabled: false,
            activeKeyId: null,
            keys: null,
        });
    }

    const activeKeyId =
        readString(
            environment,
            'NEWSLETTER_TOKEN_ACTIVE_KEY_ID',
            'v1',
        );

    if (
        !/^[a-zA-Z0-9_-]{1,32}$/u
            .test(activeKeyId)
    ) {
        throw new CommunicationsConfigurationError(
            'Invalid active newsletter encryption key identifier.',
        );
    }

    const raw =
        requireString(
            environment,
            'NEWSLETTER_TOKEN_KEYS_JSON',
        );

    let parsed;

    try {
        parsed = JSON.parse(raw);
    } catch {
        throw new CommunicationsConfigurationError(
            'Newsletter encryption key registry is invalid JSON.',
        );
    }

    if (
        !parsed
        || typeof parsed !== 'object'
        || Array.isArray(parsed)
    ) {
        throw new CommunicationsConfigurationError(
            'Invalid newsletter encryption key registry.',
        );
    }

    const entries =
        Object.entries(parsed);

    if (
        entries.length === 0
        || entries.length > 20
    ) {
        throw new CommunicationsConfigurationError(
            'Invalid newsletter encryption key count.',
        );
    }

    const keys =
        Object.create(null);

    for (
        const [keyId, key]
        of entries
    ) {
        if (
            !/^[a-zA-Z0-9_-]{1,32}$/u
                .test(keyId)
            || typeof key !== 'string'
            || !/^[a-fA-F0-9]{64}$/u
                .test(key)
        ) {
            throw new CommunicationsConfigurationError(
                'Invalid newsletter encryption key entry.',
            );
        }

        keys[keyId] = key;
    }

    if (
        !Object.hasOwn(
            keys,
            activeKeyId,
        )
    ) {
        throw new CommunicationsConfigurationError(
            'Active newsletter encryption key is missing.',
        );
    }

    return Object.freeze({
        enabled: true,
        activeKeyId,
        keys: Object.freeze(keys),
    });
}


/* =========================================================
   6. NEWSLETTER CONFIGURATION
========================================================= */

function loadNewsletterConfiguration(
    environment,
) {
    const enabled =
        newsletterConfig.enabled === true;

    const consentPersistenceReady =
        readBoolean(
            environment,
            'NEWSLETTER_CONSENT_PERSISTENCE_READY',
        );

    const confirmationExpiryHours =
        newsletterConfig.confirmationExpiryHours
        ?? 24;

    if (
        !Number.isSafeInteger(
            confirmationExpiryHours,
        )
        || confirmationExpiryHours < 1
        || confirmationExpiryHours > 168
    ) {
        throw new CommunicationsConfigurationError(
            'Invalid newsletter confirmation expiry.',
        );
    }

    const rawOrigin =
        readString(
            environment,
            'NEWSLETTER_FRONTEND_ORIGIN',
        );

    const frontendOrigin =
        rawOrigin
            ? normalizeFrontendOrigin(
                rawOrigin,
                environment.NODE_ENV === 'production',
            )
            : null;

    return Object.freeze({
        enabled,

        consentPersistenceReady,

        frontendOrigin,

        confirmationTtlSeconds:
            confirmationExpiryHours * 3600,
    });
}


/* =========================================================
   7. COMPLETE COMMUNICATIONS CONFIGURATION

   Never serialize or log the returned configuration.
   It contains provider credentials and encryption keys.
========================================================= */

export function loadCommunicationsConfiguration(
    environment = process.env,
) {
    return Object.freeze({
        email:
            loadEmailConfiguration(
                environment,
            ),

        tokenSecurity:
            loadTokenSecurityConfiguration(
                environment,
            ),

        newsletter:
            loadNewsletterConfiguration(
                environment,
            ),
    });
}


/* =========================================================
   8. SAFE CONFIGURATION SUMMARY
========================================================= */

export function summarizeCommunicationsConfiguration(
    configuration,
) {
    return {
        emailEnabled:
            configuration.email.enabled,

        emailProvider:
            configuration.email.provider,

        tokenSecurityEnabled:
            configuration.tokenSecurity.enabled,

        newsletterEnabled:
            configuration.newsletter.enabled,

        consentPersistenceReady:
            configuration.newsletter
                .consentPersistenceReady,

        frontendOriginConfigured:
            Boolean(
                configuration.newsletter
                    .frontendOrigin,
            ),
    };
}
