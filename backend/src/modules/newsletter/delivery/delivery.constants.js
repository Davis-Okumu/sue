export const DELIVERY_PROVIDER = 'resend';

export const DELIVERY_STATUSES = Object.freeze([
    'pending',
    'queued',
    'processing',
    'retry_wait',
    'accepted',
    'uncertain',
    'failed',
    'suppressed',
    'cancelled',
]);

export const DELIVERY_ATTEMPT_STATUSES = Object.freeze([
    'started',
    'accepted',
    'retryable_failure',
    'permanent_failure',
    'uncertain',
    'aborted',
]);

export const DELIVERY_OUTCOMES = Object.freeze({
    ACCEPTED: 'accepted',
    RETRYABLE: 'retryable_failure',
    PERMANENT: 'permanent_failure',
    UNCERTAIN: 'uncertain',
    ABORTED: 'aborted',
});

export const DELIVERY_LIMITS = Object.freeze({
    DEFAULT_TIMEOUT_MS: 15000,
    MIN_TIMEOUT_MS: 1000,
    MAX_TIMEOUT_MS: 60000,
    MAX_ATTEMPTS: 20,
    DEFAULT_ATTEMPTS: 5,
    MAX_EMAIL_LENGTH: 254,
    MAX_SUBJECT_LENGTH: 255,
    MAX_BODY_BYTES: 1048576,
    MAX_BATCH_SIZE: 100,
    MAX_IDEMPOTENCY_KEY_LENGTH: 128,
});

export const DELIVERY_CODES = Object.freeze({
    DISABLED: 'CAMPAIGN_DELIVERY_DISABLED',
    CONFIGURATION: 'DELIVERY_CONFIGURATION_UNAVAILABLE',
    INVALID_MESSAGE: 'INVALID_CAMPAIGN_MESSAGE',
    CONSENT_REQUIRED: 'SUBSCRIBER_CONSENT_REQUIRED',
    SUPPRESSION_UNAVAILABLE: 'SUPPRESSION_CHECK_UNAVAILABLE',
    SUPPRESSED: 'RECIPIENT_SUPPRESSED',
    TOKEN_UNAVAILABLE: 'UNSUBSCRIBE_TOKEN_UNAVAILABLE',
    TOKEN_MISMATCH: 'UNSUBSCRIBE_TOKEN_MISMATCH',
    PROVIDER_ACCEPTED: 'PROVIDER_ACCEPTED',
    PROVIDER_RATE_LIMITED: 'PROVIDER_RATE_LIMITED',
    PROVIDER_REJECTED: 'PROVIDER_REJECTED',
    PROVIDER_AUTHORIZATION: 'PROVIDER_AUTHORIZATION_FAILED',
    PROVIDER_UNCERTAIN: 'PROVIDER_OUTCOME_UNCERTAIN',
    QUEUE_REQUIRED: 'DURABLE_QUEUE_REQUIRED',
    CAMPAIGN_UNAVAILABLE: 'CAMPAIGN_UNAVAILABLE',
    RECIPIENT_UNAVAILABLE: 'RECIPIENT_UNAVAILABLE',
});

export const TERMINAL_DELIVERY_STATUSES = Object.freeze([
    'accepted',
    'failed',
    'suppressed',
    'cancelled',
]);

// An uncertain outcome is not eligible for automatic retry.
export const AUTOMATIC_RETRY_STATUSES = Object.freeze([
    'queued',
    'retry_wait',
]);
