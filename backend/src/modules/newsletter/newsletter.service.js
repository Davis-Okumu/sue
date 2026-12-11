import {
    randomBytes,
    createHash,
} from 'node:crypto';

import {
    ApiError,
} from '../../utils/api-error.js';

import * as repository
    from './newsletter.repository.js';

import * as validation
    from './newsletter.validation.js';


/* =========================================================
   1. SERVICE CONSTANTS
========================================================= */

export const NEWSLETTER_SERVICE_OPERATIONS =
    Object.freeze({
        CONFIGURATION: 'configuration',

        SUBSCRIBE: 'subscribe',

        RESEND_CONFIRMATION: 'resendConfirmation',

        CONFIRM: 'confirm',

        UNSUBSCRIBE: 'unsubscribe',

        LIST_SUBSCRIBERS: 'listSubscribers',

        GET_SUBSCRIBER: 'getSubscriber',

        STATISTICS: 'statistics',

        ADMIN_UNSUBSCRIBE: 'adminUnsubscribe',

        CLEANUP: 'cleanup',
    });


export const NEWSLETTER_SERVICE_LIMITS =
    Object.freeze({
        TOKEN_BYTES: 32,

        TOKEN_LENGTH: 64,

        DEFAULT_CONFIRMATION_TTL_SECONDS: 86400,

        MAX_CONFIRMATION_TTL_SECONDS: 604800,

        DEFAULT_CLEANUP_BATCH_SIZE: 500,

        MAX_CLEANUP_BATCH_SIZE: 1000,
    });


export const NEWSLETTER_SERVICE_ERROR_CODES =
    Object.freeze({
        DISABLED: 'NEWSLETTER_DISABLED',

        UNAVAILABLE: 'NEWSLETTER_UNAVAILABLE',

        VALIDATION_FAILED: 'NEWSLETTER_VALIDATION_FAILED',

        PRIVACY_POLICY_UNAVAILABLE:
            'NEWSLETTER_PRIVACY_POLICY_UNAVAILABLE',

        PRIVACY_POLICY_CHANGED:
            'NEWSLETTER_PRIVACY_POLICY_CHANGED',

        INVALID_TOKEN: 'NEWSLETTER_INVALID_TOKEN',

        DELIVERY_FAILED: 'NEWSLETTER_DELIVERY_FAILED',

        FORBIDDEN: 'NEWSLETTER_FORBIDDEN',

        SUBSCRIBER_NOT_FOUND:
            'NEWSLETTER_SUBSCRIBER_NOT_FOUND',
    });


const LIMITS =
    NEWSLETTER_SERVICE_LIMITS;


const ERRORS =
    NEWSLETTER_SERVICE_ERROR_CODES;


const OPERATIONS =
    validation.NEWSLETTER_VALIDATION_OPERATIONS;


const TOKEN_PATTERN =
    /^[a-f0-9]{64}$/u;


const PRIVACY_VERSION_PATTERN =
    /^[a-zA-Z0-9._-]{1,50}$/u;


/* =========================================================
   2. SERVICE DEPENDENCIES

   All dependencies must be registered by trusted
   application initialization code.

   Never accept dependency configuration from HTTP
   requests.
========================================================= */

let serviceDependencies = Object.freeze({
    enabled: false,

    consentPersistenceReady: false,

    confirmationTtlSeconds:
        LIMITS.DEFAULT_CONFIRMATION_TTL_SECONDS,

    getPrivacyPolicy: null,

    requestSubscriptionWithConsent: null,

    sendConfirmationEmail: null,

    confirmSubscription: null,

    authorizeAdministrator: null,
});


export function configureNewsletterService(
    options = {},
) {
    if (
        !options
        || typeof options !== 'object'
        || Array.isArray(options)
    ) {
        throw new TypeError(
            'Invalid newsletter service configuration.',
        );
    }

    const confirmationTtlSeconds =
        options.confirmationTtlSeconds
        ?? LIMITS.DEFAULT_CONFIRMATION_TTL_SECONDS;

    repository.normalizeConfirmationTtl(
        confirmationTtlSeconds,
    );

    const callbackNames = [
        'getPrivacyPolicy',

        'requestSubscriptionWithConsent',

        'sendConfirmationEmail',

        'confirmSubscription',

        'authorizeAdministrator',
    ];

    for (const name of callbackNames) {
        if (
            options[name] !== undefined
            && options[name] !== null
            && typeof options[name] !== 'function'
        ) {
            throw new TypeError(
                `Invalid newsletter dependency: ${name}.`,
            );
        }
    }

    serviceDependencies = Object.freeze({
        enabled:
            options.enabled === true,

        consentPersistenceReady:
            options.consentPersistenceReady === true,

        confirmationTtlSeconds,

        getPrivacyPolicy:
            options.getPrivacyPolicy ?? null,

        requestSubscriptionWithConsent:
            options.requestSubscriptionWithConsent
            ?? null,

        sendConfirmationEmail:
            options.sendConfirmationEmail ?? null,

        confirmSubscription:
            options.confirmSubscription ?? null,

        authorizeAdministrator:
            options.authorizeAdministrator ?? null,
    });

    return getNewsletterServiceAvailability();
}


/* =========================================================
   3. SERVICE AVAILABILITY

   Fail closed when a required integration is missing.
========================================================= */

export function getNewsletterServiceAvailability() {
    const dependencies = serviceDependencies;

    const privacyPolicyReady =
        typeof dependencies.getPrivacyPolicy
        === 'function';

    const consentPersistenceReady =
        dependencies.consentPersistenceReady === true
        && typeof dependencies
            .requestSubscriptionWithConsent
            === 'function';

    const confirmationDeliveryReady =
        typeof dependencies.sendConfirmationEmail
        === 'function';

    const confirmationReady =
        typeof dependencies.confirmSubscription
        === 'function';

    const administrationReady =
        typeof dependencies.authorizeAdministrator
        === 'function';

    return {
        enabled:
            dependencies.enabled === true,

        privacyPolicyReady,

        consentPersistenceReady,

        confirmationDeliveryReady,

        confirmationReady,

        administrationReady,

        subscriptionAvailable:
            dependencies.enabled === true
            && privacyPolicyReady
            && consentPersistenceReady
            && confirmationDeliveryReady
            && confirmationReady,

        confirmationAvailable:
            dependencies.enabled === true
            && consentPersistenceReady
            && confirmationReady,

        /*
         * Unsubscribe must remain available even when
         * new subscriptions have been disabled.
         */

        unsubscribeAvailable: true,
    };
}


/* =========================================================
   4. SAFE SERVICE ERRORS
========================================================= */

function createServiceError(
    message,
    statusCode,
    code,
) {
    const error = new Error(message);

    error.name = 'NewsletterServiceError';

    error.status = statusCode;

    error.statusCode = statusCode;

    error.code = code;

    return error;
}


function createUnavailableError() {
    return createServiceError(
        'Newsletter subscriptions are currently unavailable.',
        503,
        ERRORS.UNAVAILABLE,
    );
}


function createInvalidTokenError() {
    return createServiceError(
        'This newsletter link is invalid or has expired.',
        400,
        ERRORS.INVALID_TOKEN,
    );
}


function createValidationError() {
    return createServiceError(
        'Invalid newsletter request.',
        400,
        ERRORS.VALIDATION_FAILED,
    );
}


function assertSubscriptionAvailable() {
    if (
        !getNewsletterServiceAvailability()
            .subscriptionAvailable
    ) {
        throw createUnavailableError();
    }
}


/* =========================================================
   5. SECURE TOKEN GENERATION
========================================================= */

export function generateNewsletterToken() {
    return randomBytes(
        LIMITS.TOKEN_BYTES,
    ).toString('hex');
}


export function isValidNewsletterToken(token) {
    return (
        typeof token === 'string'
        && TOKEN_PATTERN.test(token)
    );
}


export function hashNewsletterToken(token) {
    if (!isValidNewsletterToken(token)) {
        throw createInvalidTokenError();
    }

    return createHash('sha256')
        .update(token, 'utf8')
        .digest('hex');
}


export function createNewsletterTokenPair() {
    const token = generateNewsletterToken();

    return {
        token,

        tokenHash:
            hashNewsletterToken(token),
    };
}


/* =========================================================
   6. PRIVACY POLICY RESOLUTION

   Expected dependency response:

   {
       published: true,
       version: '1.0',
       path: '/privacy-policy'
   }

   The dependency must resolve authoritative published
   content rather than a client-supplied policy version.
========================================================= */

export async function getNewsletterPrivacyPolicy() {
    const provider =
        serviceDependencies.getPrivacyPolicy;

    if (typeof provider !== 'function') {
        throw createServiceError(
            'The newsletter privacy policy is unavailable.',
            503,
            ERRORS.PRIVACY_POLICY_UNAVAILABLE,
        );
    }

    const policy = await provider();

    if (
        !policy
        || policy.published !== true
        || typeof policy.version !== 'string'
        || !PRIVACY_VERSION_PATTERN.test(
            policy.version,
        )
    ) {
        throw createServiceError(
            'The newsletter privacy policy is unavailable.',
            503,
            ERRORS.PRIVACY_POLICY_UNAVAILABLE,
        );
    }

    return {
        version: policy.version,

        path: '/privacy-policy',

        published: true,
    };
}


/* =========================================================
   7. CONSENT ENFORCEMENT
========================================================= */

export async function assertNewsletterConsent(input) {
    if (
        !input
        || input.consent !== true
    ) {
        throw createValidationError();
    }

    const policy =
        await getNewsletterPrivacyPolicy();

    if (
        input.privacyPolicyVersion !==
        policy.version
    ) {
        throw createServiceError(
            'The privacy policy has changed. Please review it and consent again.',
            409,
            ERRORS.PRIVACY_POLICY_CHANGED,
        );
    }

    return {
        accepted: true,

        privacyPolicyVersion:
            policy.version,
    };
}


/* =========================================================
   8. PUBLIC CONFIGURATION
========================================================= */

export async function getNewsletterConfiguration() {
    const availability =
        getNewsletterServiceAvailability();

    let privacyPolicy = null;

    if (availability.privacyPolicyReady) {
        try {
            privacyPolicy =
                await getNewsletterPrivacyPolicy();
        } catch (error) {
            if (
                error?.code !==
                ERRORS.PRIVACY_POLICY_UNAVAILABLE
            ) {
                throw error;
            }
        }
    }

    return {
        enabled:
            availability.enabled,

        subscriptionEnabled:
            availability.subscriptionAvailable
            && Boolean(privacyPolicy),

        confirmationEnabled:
            availability.confirmationAvailable,

        unsubscribeEnabled: true,

        doubleOptIn: true,

        requireConsent: true,

        privacyPolicyAvailable:
            Boolean(privacyPolicy),

        privacyPolicyVersion:
            privacyPolicy?.version ?? null,

        privacyPolicyPath:
            '/privacy-policy',

        confirmationExpiresInSeconds:
            serviceDependencies
                .confirmationTtlSeconds,

        fields: {
            email: {
                required: true,

                maxLength: 254,
            },

            name: {
                required: false,

                maxLength: 255,
            },

            consent: {
                required: true,
            },
        },
    };
}


/* =========================================================
   9. PUBLIC RESPONSE SERIALIZATION

   Do not disclose whether an email address already
   belongs to an existing subscriber.
========================================================= */

function createSubscriptionResponse() {
    return {
        accepted: true,

        message:
            'If confirmation is required, an email will be sent to the address provided.',

        doubleOptIn: true,
    };
}


function createConfirmationResponse() {
    return {
        confirmed: true,

        message:
            'Your newsletter subscription has been confirmed.',
    };
}


function createUnsubscribeResponse() {
    return {
        accepted: true,

        message:
            'If this link belongs to an active subscription, it has been unsubscribed.',
    };
}


/* =========================================================
   10. CONFIRMATION EMAIL DELIVERY

   The email adapter must reject when delivery has not
   been accepted by the configured provider.

   It must not log raw tokens or complete message URLs.
========================================================= */

async function deliverConfirmationEmail(input) {
    const sender =
        serviceDependencies.sendConfirmationEmail;

    if (typeof sender !== 'function') {
        throw createUnavailableError();
    }

    const result = await sender({
        email: input.email,

        name: input.name ?? null,

        token: input.token,

        expiresInSeconds:
            serviceDependencies
                .confirmationTtlSeconds,
    });

    if (result?.accepted !== true) {
        throw createServiceError(
            'Newsletter confirmation could not be delivered.',
            503,
            ERRORS.DELIVERY_FAILED,
        );
    }
}


/* =========================================================
   11. SUBSCRIPTION WORKFLOW

   The persistence dependency must atomically:

   - Create or renew a pending subscription.
   - Record the accepted privacy policy version.
   - Generate the consent timestamp in the database.
   - Enforce unique email addresses.
   - Preserve active subscriptions.
   - Enforce a resend cooldown.
   - Store only the confirmation token hash.

   No email is sent before persistence succeeds.
========================================================= */

async function processSubscription(
    input,
    mode,
) {
    assertSubscriptionAvailable();

    const consent =
        await assertNewsletterConsent(input);

    const email =
        repository.normalizeNewsletterEmail(
            input.email,
        );

    const name =
        repository.normalizeNewsletterName(
            input.name,
        );

    const tokenPair =
        createNewsletterTokenPair();

    const persist =
        serviceDependencies
            .requestSubscriptionWithConsent;

    const result = await persist({
        email,

        name,

        mode,

        consentAccepted:
            consent.accepted,

        privacyPolicyVersion:
            consent.privacyPolicyVersion,

        confirmationTokenHash:
            tokenPair.tokenHash,

        confirmationTtlSeconds:
            serviceDependencies
                .confirmationTtlSeconds,
    });

    if (
        !result
        || typeof result.shouldSendConfirmation
            !== 'boolean'
    ) {
        throw ApiError.internal(
            'Invalid newsletter persistence result.',
        );
    }

    if (!result.shouldSendConfirmation) {
        return createSubscriptionResponse();
    }

    try {
        await deliverConfirmationEmail({
            email,

            name,

            token:
                tokenPair.token,
        });
    } catch {
        /*
         * Revoke only the token generated by this
         * request. Never revoke a newer token.
         */

        try {
            await repository
                .revokeNewsletterConfirmation(
                    tokenPair.tokenHash,
                );
        } catch {
            throw ApiError.internal(
                'Newsletter delivery recovery failed.',
            );
        }

        /*
         * Preserve a generic public response to avoid
         * revealing existing subscriber status.
         *
         * Provider failure reporting belongs in the
         * trusted notification integration.
         */

        return createSubscriptionResponse();
    }

    return createSubscriptionResponse();
}


/* =========================================================
   12. SUBSCRIBE
========================================================= */

export async function subscribeNewsletter(input) {
    const parsed =
        validation.parseNewsletterSubscription(
            input,
        );

    if (!parsed.valid) {
        throw createValidationError();
    }

    return processSubscription(
        parsed.data,
        'subscribe',
    );
}


/* =========================================================
   13. RESEND CONFIRMATION
========================================================= */

export async function resendNewsletterConfirmation(
    input,
) {
    const parsed =
        validation.parseNewsletterResendConfirmation(
            input,
        );

    if (!parsed.valid) {
        throw createValidationError();
    }

    return processSubscription(
        parsed.data,
        'resend',
    );
}


/* =========================================================
   14. CONFIRM SUBSCRIPTION

   The confirmation dependency must atomically consume
   the confirmation token and activate the subscriber.

   It must verify that valid consent was persisted.
========================================================= */

export async function confirmNewsletter(input) {
    const parsed =
        validation.parseNewsletterConfirmation(
            input,
        );

    if (!parsed.valid) {
        throw createInvalidTokenError();
    }

    if (
        !getNewsletterServiceAvailability()
            .confirmationAvailable
    ) {
        throw createUnavailableError();
    }

    const confirmationTokenHash =
        hashNewsletterToken(
            parsed.data.token,
        );

    const unsubscribeToken =
        createNewsletterTokenPair();

    const result =
        await serviceDependencies
            .confirmSubscription({
                confirmationTokenHash,

                unsubscribeTokenHash:
                    unsubscribeToken.tokenHash,

                /*
                 * The adapter must arrange secure
                 * delivery of this unsubscribe token.
                 */

                unsubscribeToken:
                    unsubscribeToken.token,
            });

    if (result?.confirmed !== true) {
        throw createInvalidTokenError();
    }

    return createConfirmationResponse();
}


/* =========================================================
   15. UNSUBSCRIBE

   Does not require an authenticated customer session.
   Possession of a valid token authorizes this action.
========================================================= */

export async function unsubscribeNewsletter(input) {
    const parsed =
        validation.parseNewsletterUnsubscribe(
            input,
        );

    if (!parsed.valid) {
        throw createInvalidTokenError();
    }

    const tokenHash =
        hashNewsletterToken(
            parsed.data.token,
        );

    await repository.unsubscribeNewsletterByToken(
        tokenHash,
    );

    /*
     * A repeated unsubscribe request receives the
     * same public response.
     */

    return createUnsubscribeResponse();
}


/* =========================================================
   16. ADMINISTRATIVE AUTHORIZATION

   Never trust a caller-supplied role or isAdmin flag.
   Authorization must resolve trusted server-side
   authentication context.
========================================================= */

async function assertNewsletterAdministrator(
    context,
    permission,
) {
    const authorize =
        serviceDependencies.authorizeAdministrator;

    if (typeof authorize !== 'function') {
        throw createServiceError(
            'Newsletter administration is unavailable.',
            403,
            ERRORS.FORBIDDEN,
        );
    }

    const authorized = await authorize({
        context,

        permission,
    });

    if (authorized !== true) {
        throw createServiceError(
            'You are not authorized to perform this operation.',
            403,
            ERRORS.FORBIDDEN,
        );
    }
}


/* =========================================================
   17. ADMINISTRATIVE SUBSCRIBER LIST
========================================================= */

export async function listNewsletterSubscribers(
    input,
    context,
) {
    await assertNewsletterAdministrator(
        context,
        'newsletter.read',
    );

    const parsed =
        validation.parseNewsletterSubscriberList(
            input,
        );

    if (!parsed.valid) {
        throw createValidationError();
    }

    return repository.listNewsletterSubscribers(
        parsed.data,
    );
}


/* =========================================================
   18. ADMINISTRATIVE SUBSCRIBER DETAILS
========================================================= */

export async function getNewsletterSubscriber(
    input,
    context,
) {
    await assertNewsletterAdministrator(
        context,
        'newsletter.read',
    );

    const parsed =
        validation.newsletterSubscriberParamsSchema
            .safeParse(input);

    if (!parsed.success) {
        throw createValidationError();
    }

    const subscriber =
        await repository
            .findNewsletterSubscriberById(
                parsed.data.id,
            );

    if (!subscriber) {
        throw createServiceError(
            'Newsletter subscriber not found.',
            404,
            ERRORS.SUBSCRIBER_NOT_FOUND,
        );
    }

    return subscriber;
}


/* =========================================================
   19. ADMINISTRATIVE STATISTICS
========================================================= */

export async function getNewsletterStatistics(
    context,
) {
    await assertNewsletterAdministrator(
        context,
        'newsletter.read',
    );

    return repository.getNewsletterStatistics();
}


/* =========================================================
   20. ADMINISTRATIVE UNSUBSCRIBE
========================================================= */

export async function adminUnsubscribeNewsletter(
    input,
    context,
) {
    await assertNewsletterAdministrator(
        context,
        'newsletter.manage',
    );

    const parsed =
        validation.newsletterSubscriberParamsSchema
            .safeParse(input);

    if (!parsed.success) {
        throw createValidationError();
    }

    const result =
        await repository.unsubscribeNewsletterById(
            parsed.data.id,
        );

    return {
        accepted: true,

        changed:
            result.unsubscribed === true,
    };
}


/* =========================================================
   21. BACKGROUND CLEANUP

   Trusted internal job use only.
========================================================= */

export async function cleanupNewsletterConfirmations(
    options = {},
) {
    const limit =
        options.limit
        ?? LIMITS.DEFAULT_CLEANUP_BATCH_SIZE;

    if (
        !Number.isSafeInteger(limit)
        || limit < 1
        || limit > LIMITS.MAX_CLEANUP_BATCH_SIZE
    ) {
        throw new TypeError(
            'Invalid newsletter cleanup batch size.',
        );
    }

    return repository
        .cleanupExpiredNewsletterConfirmations(
            limit,
        );
}


/* =========================================================
   22. VALIDATED REQUEST ADAPTERS

   These adapters consume trusted validation results.
   They do not read raw HTTP request bodies.
========================================================= */

export async function getNewsletterConfigurationFromRequest(
    req,
) {
    validation.requireValidatedNewsletterRequest(
        req,
        OPERATIONS.CONFIGURATION,
    );

    return getNewsletterConfiguration();
}


export async function subscribeNewsletterFromRequest(
    req,
) {
    const input =
        validation.toNewsletterSubscriptionInput(
            req,
        );

    return processSubscription(
        input,
        'subscribe',
    );
}


export async function resendNewsletterConfirmationFromRequest(
    req,
) {
    const input =
        validation
            .toNewsletterResendConfirmationInput(
                req,
            );

    return processSubscription(
        input,
        'resend',
    );
}


export async function confirmNewsletterFromRequest(
    req,
) {
    return confirmNewsletter(
        validation.toNewsletterConfirmationInput(
            req,
        ),
    );
}


export async function unsubscribeNewsletterFromRequest(
    req,
) {
    return unsubscribeNewsletter(
        validation.toNewsletterUnsubscribeInput(
            req,
        ),
    );
}


export async function listNewsletterSubscribersFromRequest(
    req,
) {
    return listNewsletterSubscribers(
        validation.toNewsletterSubscriberListInput(
            req,
        ),
        req,
    );
}


export async function getNewsletterSubscriberFromRequest(
    req,
) {
    return getNewsletterSubscriber(
        validation.toNewsletterSubscriberInput(
            req,
        ),
        req,
    );
}


export async function getNewsletterStatisticsFromRequest(
    req,
) {
    validation.requireValidatedNewsletterRequest(
        req,
        OPERATIONS.STATISTICS,
    );

    return getNewsletterStatistics(req);
}


export async function adminUnsubscribeNewsletterFromRequest(
    req,
) {
    return adminUnsubscribeNewsletter(
        validation
            .toNewsletterAdminUnsubscribeInput(
                req,
            ),
        req,
    );
}


/* =========================================================
   23. SERVICE CONFIGURATION SUMMARY
========================================================= */

export function getNewsletterServiceConfiguration() {
    return {
        operations:
            Object.values(
                NEWSLETTER_SERVICE_OPERATIONS,
            ),

        limits: {
            ...LIMITS,
        },

        availability:
            getNewsletterServiceAvailability(),

        subscription: {
            doubleOptIn: true,

            explicitConsentRequired: true,

            privacyPolicyVersionRequired: true,

            atomicConsentPersistenceRequired: true,

            duplicateEmailProtection: true,

            publicEmailLookup: false,
        },

        security: {
            tokenBytes:
                LIMITS.TOKEN_BYTES,

            tokenHashAlgorithm:
                'SHA-256',

            rawTokenDatabaseStorage: false,

            publicSubscriberEnumeration: false,

            confirmationRequiresPost: true,

            unsubscribeRequiresPost: true,

            administrativeAuthorizationRequired:
                true,
        },

        runtimeVerified: false,
    };
}


/* =========================================================
   24. SERVICE EXPORTS
========================================================= */

export const newsletterService = Object.freeze({
    configureNewsletterService,

    getNewsletterServiceAvailability,

    getNewsletterServiceConfiguration,

    generateNewsletterToken,

    isValidNewsletterToken,

    hashNewsletterToken,

    createNewsletterTokenPair,

    getNewsletterPrivacyPolicy,

    assertNewsletterConsent,

    getNewsletterConfiguration,

    subscribeNewsletter,

    resendNewsletterConfirmation,

    confirmNewsletter,

    unsubscribeNewsletter,

    listNewsletterSubscribers,

    getNewsletterSubscriber,

    getNewsletterStatistics,

    adminUnsubscribeNewsletter,

    cleanupNewsletterConfirmations,

    getNewsletterConfigurationFromRequest,

    subscribeNewsletterFromRequest,

    resendNewsletterConfirmationFromRequest,

    confirmNewsletterFromRequest,

    unsubscribeNewsletterFromRequest,

    listNewsletterSubscribersFromRequest,

    getNewsletterSubscriberFromRequest,

    getNewsletterStatisticsFromRequest,

    adminUnsubscribeNewsletterFromRequest,
});


export default newsletterService;
