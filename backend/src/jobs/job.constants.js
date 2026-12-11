/* =========================================================
   SUE - Background Job Constants

   File:
   src/jobs/job.constants.js
========================================================= */

export const JOB_STATUSES = Object.freeze({
    REGISTERED: 'registered',
    DISABLED: 'disabled',
    SCHEDULED: 'scheduled',
    RUNNING: 'running',
    SUCCEEDED: 'succeeded',
    FAILED: 'failed',
    SKIPPED: 'skipped',
    TIMED_OUT: 'timed_out',
    CANCELLED: 'cancelled',
    STOPPED: 'stopped',
});


export const JOB_CATEGORIES = Object.freeze({
    AUTHENTICATION: 'authentication',
    SESSION: 'session',
    CUSTOMER: 'customer',
    CART: 'cart',
    INVENTORY: 'inventory',
    NEWSLETTER: 'newsletter',
    PAYMENT: 'payment',
    NOTIFICATION: 'notification',
    SUPPORT: 'support',
    SYSTEM: 'system',
});


export const JOB_TRIGGER_TYPES = Object.freeze({
    SCHEDULED: 'scheduled',
    STARTUP: 'startup',
    MANUAL: 'manual',
});


export const JOB_SCHEDULER_STATES = Object.freeze({
    IDLE: 'idle',
    RUNNING: 'running',
    STOPPING: 'stopping',
    STOPPED: 'stopped',
});


export const JOB_ERROR_CODES = Object.freeze({
    INVALID_DEFINITION: 'JOB_INVALID_DEFINITION',
    DUPLICATE_JOB: 'JOB_DUPLICATE',
    NOT_FOUND: 'JOB_NOT_FOUND',
    DISABLED: 'JOB_DISABLED',
    ALREADY_RUNNING: 'JOB_ALREADY_RUNNING',
    EXECUTION_FAILED: 'JOB_EXECUTION_FAILED',
    EXECUTION_TIMEOUT: 'JOB_EXECUTION_TIMEOUT',
    EXECUTION_CANCELLED: 'JOB_EXECUTION_CANCELLED',
    SCHEDULER_STOPPING: 'JOB_SCHEDULER_STOPPING',
    SCHEDULER_NOT_RUNNING: 'JOB_SCHEDULER_NOT_RUNNING',
    REGISTRY_LOCKED: 'JOB_REGISTRY_LOCKED',
});


export const JOB_LIMITS = Object.freeze({
    MAX_NAME_LENGTH: 80,

    MAX_DESCRIPTION_LENGTH: 500,

    MAX_REGISTERED_JOBS: 100,

    MIN_INTERVAL_MS: 1000,

    MAX_INTERVAL_MS: 604800000,

    MIN_TIMEOUT_MS: 1000,

    MAX_TIMEOUT_MS: 3600000,

    MAX_STARTUP_DELAY_MS: 3600000,

    MIN_BATCH_SIZE: 1,

    MAX_BATCH_SIZE: 10000,

    MAX_CONSECUTIVE_FAILURES: 1000,

    MAX_SHUTDOWN_TIMEOUT_MS: 3600000,
});


export const JOB_DEFAULTS = Object.freeze({
    ENABLED: false,

    INTERVAL_MS: 60000,

    TIMEOUT_MS: 30000,

    STARTUP_DELAY_MS: 5000,

    BATCH_SIZE: 100,

    RUN_ON_STARTUP: false,

    SHUTDOWN_TIMEOUT_MS: 30000,

    FAILURE_BACKOFF_MS: 10000,

    MAX_FAILURE_BACKOFF_MS: 300000,
});


export const JOB_NAMES = Object.freeze({
    CLEANUP_EXPIRED_SESSIONS:
        'cleanup-expired-sessions',

    CLEANUP_EXPIRED_AUTH_TOKENS:
        'cleanup-expired-auth-tokens',

    CLEANUP_EXPIRED_CARTS:
        'cleanup-expired-carts',

    CLEANUP_NEWSLETTER_CONFIRMATIONS:
        'cleanup-newsletter-confirmations',

    RECOVER_NEWSLETTER_DELIVERIES:
        'recover-newsletter-deliveries',

    RECONCILE_PAYMENTS:
        'reconcile-payments',

    PROCESS_NOTIFICATIONS:
        'process-notifications',

    CLEANUP_SUPPORT_DATA:
        'cleanup-support-data',
});


export default Object.freeze({
    JOB_STATUSES,
    JOB_CATEGORIES,
    JOB_TRIGGER_TYPES,
    JOB_SCHEDULER_STATES,
    JOB_ERROR_CODES,
    JOB_LIMITS,
    JOB_DEFAULTS,
    JOB_NAMES,
});
