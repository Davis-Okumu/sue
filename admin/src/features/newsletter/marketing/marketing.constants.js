export const MARKETING_TABS = Object.freeze([
    { id: 'overview', label: 'Overview' },
    { id: 'subscribers', label: 'Subscribers' },
    { id: 'campaigns', label: 'Campaigns' },
    { id: 'templates', label: 'Templates' },
    { id: 'audiences', label: 'Audiences' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'automations', label: 'Automations' },
    { id: 'export', label: 'Export' },
    { id: 'operations', label: 'System status' },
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

export const TEMPLATE_STATUSES = Object.freeze([
    'draft',
    'published',
    'archived',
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

export const SEGMENT_TYPES = Object.freeze([
    'static',
    'dynamic',
]);

export const SEGMENT_STATUSES = Object.freeze([
    'draft',
    'active',
    'archived',
]);

export const AUDIENCE_TYPES = Object.freeze([
    'all_eligible',
    'segment',
]);

export const DELIVERY_MODES = Object.freeze([
    'immediate',
    'scheduled',
]);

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

export const MARKETING_PAGE_SIZES = Object.freeze([
    10,
    25,
    50,
    100,
]);

export const DEFAULT_MARKETING_TIMEZONE =
    'Africa/Nairobi';

export const MARKETING_RESTRICTIONS = Object.freeze({
    campaignApproval: false,
    campaignScheduling: false,
    campaignDelivery: false,
    testEmail: false,
    automationExecution: false,
    webhookProcessing: false,
    engagementTracking: false,
    readinessEndpointAvailable: false,
});

export const MARKETING_RESTRICTION_MESSAGE =
    'Live marketing operations remain unavailable until '
    + 'backend integration and deployment verification '
    + 'are completed.';