export const TEMPLATE_STATUSES = Object.freeze([
    'draft',
    'published',
    'archived',
]);

export const TEMPLATE_VERSION_STATUSES = Object.freeze([
    'draft',
    'published',
    'superseded',
]);

export const TEMPLATE_CATEGORIES = Object.freeze([
    'general',
    'announcement',
    'book_promotion',
    'wellness_program',
    'educational',
    'seasonal',
    'welcome',
    'custom',
]);

export const CONTENT_BLOCK_TYPES = Object.freeze([
    'heading',
    'paragraph',
    'button',
    'image',
    'divider',
    'spacer',
]);

export const CAMPAIGN_STATUSES = Object.freeze([
    'draft',
    'approved',
    'scheduled',
    'queued',
    'sending',
    'completed',
    'failed',
    'cancelled',
]);

export const SEGMENT_STATUSES = Object.freeze([
    'draft',
    'active',
    'archived',
]);

export const NEWSLETTER_LIMITS = Object.freeze({
    maximumBlocks: 100,
    maximumContentBytes: 262144,
    maximumTextLength: 10000,
    maximumUrlLength: 2048,
    maximumPageSize: 100,
    defaultPageSize: 25,
});

export const CONTENT_SCHEMA_VERSION = 1;

export const RENDERER_VERSION = 'sue-email-v1';

export const ELIGIBILITY_POLICY_VERSION =
    'sue-marketing-v1';

export const CAMPAIGN_DELIVERY_ENABLED = false;
