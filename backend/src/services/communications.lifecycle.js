/* =========================================================
   SUE - Communications Application Lifecycle

   File:
   src/services/communications.lifecycle.js
========================================================= */

import {
    loadCommunicationsConfiguration,
} from '../config/communications.config.js';

import {
    queryOne,
} from '../config/database.js';

import {
    configureEmailService,
    shutdownEmailService,
    getEmailServiceStatus,
    createNewsletterEmailTransport,
} from './email/email.service.js';

import {
    configureNewsletterTokenSecurity,
    shutdownNewsletterTokenSecurity,
    getNewsletterTokenSecurityStatus,
} from '../modules/newsletter/newsletter.token-security.js';

import {
    bootstrapNewsletterModule,
    shutdownNewsletterModule,
    getNewsletterBootstrapStatus,
} from '../modules/newsletter/newsletter.bootstrap.js';


/* =========================================================
   1. LIFECYCLE STATE
========================================================= */

let initialized = false;

let initializationPromise = null;

let newsletterReady = false;

let persistenceReady = false;


/* =========================================================
   2. DATABASE SCHEMA READINESS

   Read-only readiness check performed during startup.

   Does not execute migrations or modify database data.
========================================================= */

export async function checkNewsletterPersistenceReadiness() {
    const row = await queryOne(
        `
            SELECT
                (
                    SELECT COUNT(*)
                    FROM information_schema.columns
                    WHERE table_schema = DATABASE()
                      AND table_name =
                          'newsletter_subscribers'
                      AND column_name IN (
                          'consent_accepted_at',
                          'privacy_policy_version',
                          'consent_version',
                          'confirmation_requested_at',
                          'confirmation_request_count',
                          'confirmation_window_started_at',
                          'unsubscribe_token_hash'
                      )
                ) AS subscriber_columns,

                (
                    SELECT COUNT(*)
                    FROM information_schema.columns
                    WHERE table_schema = DATABASE()
                      AND table_name =
                          'newsletter_token_recovery'
                      AND column_name IN (
                          'subscriber_id',
                          'token_hash',
                          'encryption_version',
                          'encryption_key_id',
                          'encryption_iv',
                          'encryption_auth_tag',
                          'encrypted_token',
                          'welcome_status',
                          'welcome_attempt_count',
                          'welcome_last_attempt_at',
                          'welcome_accepted_at'
                      )
                ) AS recovery_columns
        `,
    );

    return (
        Number(row?.subscriber_columns) === 7
        && Number(row?.recovery_columns) === 11
    );
}


/* =========================================================
   3. SAFE LIFECYCLE STATUS
========================================================= */

export function getCommunicationsLifecycleStatus() {
    const email =
        getEmailServiceStatus();

    const tokenSecurity =
        getNewsletterTokenSecurityStatus();

    const newsletter =
        getNewsletterBootstrapStatus();

    return {
        initialized,

        newsletterReady,

        persistenceReady,

        email: {
            configured:
                email.configured === true,

            enabled:
                email.enabled === true,

            available:
                email.available === true,

            provider:
                email.provider ?? null,
        },

        tokenSecurity: {
            enabled:
                tokenSecurity.enabled === true,

            available:
                tokenSecurity.available === true,
        },

        newsletter: {
            initialized:
                newsletter.initialized === true,

            enabled:
                newsletter.enabled === true,

            administrationReady:
                false,
        },
    };
}


/* =========================================================
   4. INITIALIZE DEPENDENCIES

   Initialization order:

   1. Read and validate configuration.
   2. Configure shared email provider.
   3. Configure token encryption.
   4. Verify database persistence readiness.
   5. Initialize newsletter dependencies.

   No credentials or raw tokens are logged.
========================================================= */

async function initializeDependencies() {
    const configuration =
        loadCommunicationsConfiguration();

    try {
        configureEmailService(
            configuration.email,
        );

        configureNewsletterTokenSecurity(
            configuration.tokenSecurity,
        );

        const requested =
            configuration.newsletter.enabled;

        const explicitlyReady =
            configuration.newsletter
                .consentPersistenceReady;

        persistenceReady = false;

        if (
            requested
            && explicitlyReady
        ) {
            persistenceReady =
                await checkNewsletterPersistenceReadiness();

            if (!persistenceReady) {
                const error = new Error(
                    'Newsletter database schema is not ready.',
                );

                error.code =
                    'NEWSLETTER_SCHEMA_NOT_READY';

                throw error;
            }
        }

        const email =
            getEmailServiceStatus();

        const tokenSecurity =
            getNewsletterTokenSecurityStatus();

        newsletterReady = (
            requested
            && persistenceReady
            && email.available === true
            && tokenSecurity.available === true
            && Boolean(
                configuration.newsletter
                    .frontendOrigin,
            )
        );

        const sendEmail =
            newsletterReady
                ? createNewsletterEmailTransport()
                : null;

        bootstrapNewsletterModule({
            enabled:
                newsletterReady,

            consentPersistenceReady:
                persistenceReady,

            confirmationTtlSeconds:
                configuration.newsletter
                    .confirmationTtlSeconds,

            frontendOrigin:
                configuration.newsletter
                    .frontendOrigin,

            sendEmail,
        });

        initialized = true;

        return getCommunicationsLifecycleStatus();
    } catch (error) {
        await shutdownCommunicationsDependencies();

        throw error;
    }
}


/* =========================================================
   5. PUBLIC INITIALIZATION

   Concurrent initialization calls share one promise.
========================================================= */

export async function initializeCommunicationsDependencies() {
    if (initialized) {
        return getCommunicationsLifecycleStatus();
    }

    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise =
        initializeDependencies();

    try {
        return await initializationPromise;
    } finally {
        initializationPromise = null;
    }
}


/* =========================================================
   6. GRACEFUL SHUTDOWN

   The server must stop accepting requests and finish
   active requests before calling this operation.

   Shut down dependent modules before their providers.
========================================================= */

export async function shutdownCommunicationsDependencies() {
    const failures = [];

    const operations = [
        {
            name: 'newsletter',

            stop:
                shutdownNewsletterModule,
        },
        {
            name: 'newsletter-token-security',

            stop:
                shutdownNewsletterTokenSecurity,
        },
        {
            name: 'email-service',

            stop:
                shutdownEmailService,
        },
    ];

    for (const operation of operations) {
        try {
            await operation.stop();
        } catch {
            failures.push(operation.name);
        }
    }

    initialized = false;

    newsletterReady = false;

    persistenceReady = false;

    if (failures.length > 0) {
        const error = new Error(
            'Communications dependency shutdown failed.',
        );

        error.code =
            'COMMUNICATIONS_SHUTDOWN_FAILED';

        throw error;
    }

    return getCommunicationsLifecycleStatus();
}


export default Object.freeze({
    initializeCommunicationsDependencies,

    shutdownCommunicationsDependencies,

    getCommunicationsLifecycleStatus,

    checkNewsletterPersistenceReadiness,
});
