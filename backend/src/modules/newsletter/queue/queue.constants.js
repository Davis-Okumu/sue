export const QUEUE_SCHEMA_VERSION = 1;

export const QUEUE_PREPARATION_ENABLED = false;

export const QUEUE_LIMITS = Object.freeze({
    RECIPIENT_PAGE_SIZE: 100,
    MAX_PREPARATION_RECIPIENTS: 10000,
    DEFAULT_MAX_ATTEMPTS: 5,
    MAX_ATTEMPTS: 20,
    DEFAULT_LEASE_SECONDS: 120,
    MAX_WORKER_CONCURRENCY: 5,
});

export const RECIPIENT_STATUSES = Object.freeze([
    'pending',
    'eligible',
    'excluded',
    'cancelled',
]);

export const RECIPIENT_SELECTION_SOURCES = Object.freeze([
    'all_eligible',
    'static_segment',
    'dynamic_segment',
]);

export const QUEUE_CODES = Object.freeze({
    DISABLED: 'QUEUE_PREPARATION_DISABLED',
    INVALID_CAMPAIGN: 'INVALID_CAMPAIGN',
    INVALID_SNAPSHOT: 'INVALID_CAMPAIGN_SNAPSHOT',
    INVALID_AUDIENCE: 'INVALID_CAMPAIGN_AUDIENCE',
    REVISION_CONFLICT: 'CAMPAIGN_REVISION_CONFLICT',
    RECIPIENT_LIMIT: 'RECIPIENT_PREPARATION_LIMIT',
    NO_ELIGIBLE_RECIPIENTS: 'NO_ELIGIBLE_RECIPIENTS',
    SUPPRESSION_UNAVAILABLE: 'SUPPRESSION_CHECK_UNAVAILABLE',
    CONSENT_REQUIRED: 'SUBSCRIBER_CONSENT_REQUIRED',
    SUPPRESSED: 'RECIPIENT_SUPPRESSED',
    AUTOMATION_UNSUPPORTED: 'AUTOMATION_AUDIENCE_UNSUPPORTED',
});

export function getQueuePreparationStatus() {
    return Object.freeze({
        preparationEnabled: QUEUE_PREPARATION_ENABLED,
        schemaVersion: QUEUE_SCHEMA_VERSION,
        workerRegistered: false,
        providerSubmissionEnabled: false,
        limits: QUEUE_LIMITS,
    });
}
