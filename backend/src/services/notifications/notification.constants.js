/* =========================================================
   SUE - Notification Constants
========================================================= */

export const NOTIFICATION_CHANNELS = Object.freeze({
    EMAIL: 'email',

    SMS: 'sms',
});


export const NOTIFICATION_STATUSES = Object.freeze({
    QUEUED: 'queued',

    PROCESSING: 'processing',

    ACCEPTED: 'accepted',

    DELIVERED: 'delivered',

    RETRY_PENDING: 'retry_pending',

    FAILED: 'failed',

    CANCELLED: 'cancelled',

    EXPIRED: 'expired',

    REVIEW_REQUIRED: 'review_required',
});


export const NOTIFICATION_TYPES = Object.freeze({
    CUSTOMER_EMAIL_VERIFICATION:
        'customer_email_verification',

    CUSTOMER_PHONE_VERIFICATION:
        'customer_phone_verification',

    CUSTOMER_PASSWORD_RESET:
        'customer_password_reset',

    ADMIN_AUTHENTICATION:
        'admin_authentication',

    ORDER_CONFIRMATION:
        'order_confirmation',

    PAYMENT_CONFIRMATION:
        'payment_confirmation',

    SHIPPING_UPDATE:
        'shipping_update',

    DELIVERY_CONFIRMATION:
        'delivery_confirmation',

    ORDER_CANCELLATION:
        'order_cancellation',

    REFUND_CONFIRMATION:
        'refund_confirmation',

    CONTACT_ACKNOWLEDGEMENT:
        'contact_acknowledgement',

    SUPPORT_NOTIFICATION:
        'support_notification',

    SUPPORT_REPLY:
        'support_reply',

    ADMIN_NOTIFICATION:
        'admin_notification',

    SECURITY_ALERT:
        'security_alert',
});


export const NOTIFICATION_PRIORITIES = Object.freeze({
    LOW: 10,

    NORMAL: 50,

    HIGH: 80,

    CRITICAL: 100,
});


export const NOTIFICATION_OUTCOMES = Object.freeze({
    ACCEPTED: 'accepted',

    DEFERRED: 'deferred',

    FAILED: 'failed',

    EXPIRED: 'expired',

    SKIPPED: 'skipped',

    CANCELLED: 'cancelled',

    REVIEW_REQUIRED: 'review_required',
});


export const NOTIFICATION_ERROR_CODES = Object.freeze({
    INVALID_CONFIGURATION:
        'NOTIFICATION_INVALID_CONFIGURATION',

    INVALID_NOTIFICATION:
        'NOTIFICATION_INVALID_NOTIFICATION',

    INVALID_RECIPIENT:
        'NOTIFICATION_INVALID_RECIPIENT',

    INVALID_PROVIDER:
        'NOTIFICATION_INVALID_PROVIDER',

    PROVIDER_UNAVAILABLE:
        'NOTIFICATION_PROVIDER_UNAVAILABLE',

    PROVIDER_RESPONSE_INVALID:
        'NOTIFICATION_PROVIDER_RESPONSE_INVALID',

    DELIVERY_UNKNOWN:
        'NOTIFICATION_DELIVERY_UNKNOWN',

    DELIVERY_REJECTED:
        'NOTIFICATION_DELIVERY_REJECTED',

    DELIVERY_FAILED:
        'NOTIFICATION_DELIVERY_FAILED',

    ATTEMPT_LIMIT_REACHED:
        'NOTIFICATION_ATTEMPT_LIMIT_REACHED',

    INVALID_CLAIM:
        'NOTIFICATION_INVALID_CLAIM',

    PERSISTENCE_UNAVAILABLE:
        'NOTIFICATION_PERSISTENCE_UNAVAILABLE',

    PROCESSOR_UNAVAILABLE:
        'NOTIFICATION_PROCESSOR_UNAVAILABLE',

    EXPIRED:
        'NOTIFICATION_EXPIRED',
});


export const NOTIFICATION_LIMITS = Object.freeze({
    DEFAULT_BATCH_SIZE: 25,

    MAX_BATCH_SIZE: 100,

    DEFAULT_MAX_ATTEMPTS: 5,

    MAX_CONFIGURABLE_ATTEMPTS: 20,

    DEFAULT_RETRY_DELAY_SECONDS: 60,

    MAX_RETRY_DELAY_SECONDS: 3600,

    MAX_EMAIL_LENGTH: 254,

    MAX_SUBJECT_LENGTH: 255,

    MAX_SMS_LENGTH: 1600,

    MAX_EMAIL_BODY_BYTES: 1048576,

    MAX_IDENTIFIER_LENGTH: 128,

    MAX_PROVIDER_REFERENCE_LENGTH: 255,
});


export const NOTIFICATION_JOB_DEFAULTS = Object.freeze({
    ENABLED: false,

    INTERVAL_MS: 30000,

    TIMEOUT_MS: 300000,

    STARTUP_DELAY_MS: 60000,

    BATCH_SIZE: 25,

    MAX_ATTEMPTS: 5,
});


export default Object.freeze({
    NOTIFICATION_CHANNELS,

    NOTIFICATION_STATUSES,

    NOTIFICATION_TYPES,

    NOTIFICATION_PRIORITIES,

    NOTIFICATION_OUTCOMES,

    NOTIFICATION_ERROR_CODES,

    NOTIFICATION_LIMITS,

    NOTIFICATION_JOB_DEFAULTS,
});
