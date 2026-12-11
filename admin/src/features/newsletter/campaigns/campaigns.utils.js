import {
    createCampaignForm,
} from './campaigns.validation.js';

export function campaignToForm(campaign) {
    const defaults = createCampaignForm();

    if (!campaign) {
        return defaults;
    }

    const form = {};

    for (const key of Object.keys(defaults)) {
        form[key] = Object.hasOwn(campaign, key)
            ? campaign[key]
            : defaults[key];
    }

    return {
        ...form,
        name: form.name ?? '',
        description: form.description ?? '',
        subject: form.subject ?? '',
        previewText: form.previewText ?? '',
        senderName: form.senderName ?? '',
        senderEmail: form.senderEmail ?? '',
        replyToEmail: form.replyToEmail ?? '',
        scheduledAt: normalizeStoredDate(form.scheduledAt),
    };
}

export function normalizeStoredDate(value) {
    if (!value) return null;

    if (
        typeof value === 'string'
        && /^\d{4}-\d{2}-\d{2} /u.test(value)
    ) {
        return `${value.replace(' ', 'T')}Z`;
    }

    return value;
}

export function normalizeCampaignCollection(value) {
    if (
        !value
        || !Array.isArray(value.items)
        || !value.pagination
        || typeof value.pagination !== 'object'
    ) {
        throw new Error(
            'Unexpected campaign collection response.',
        );
    }

    const pagination = value.pagination;

    for (const key of [
        'page',
        'limit',
        'total',
        'totalPages',
    ]) {
        if (
            !Number.isSafeInteger(pagination[key])
            || pagination[key] < 0
        ) {
            throw new Error(
                'Invalid campaign pagination response.',
            );
        }
    }

    return value;
}

export function normalizeCampaignRecord(value) {
    if (
        !value
        || typeof value.id !== 'string'
        || !Number.isSafeInteger(value.revision)
        || typeof value.status !== 'string'
    ) {
        throw new Error(
            'Unexpected campaign details response.',
        );
    }

    return value;
}

export function canEditCampaign(campaign) {
    return (
        campaign?.campaignType === 'regular'
        && campaign?.status === 'draft'
        && campaign?.capabilities?.canEdit === true
    );
}

export function canCancelCampaign(campaign) {
    return (
        campaign?.campaignType === 'regular'
        && campaign?.capabilities?.canCancel === true
    );
}

export function buildCampaignListQuery(filters) {
    return {
        page: filters.page,
        limit: filters.limit,
        search: filters.search?.trim() || undefined,
        status: filters.status || undefined,
        campaignType:
            filters.campaignType || undefined,
    };
}

export function formatScheduleInput(value) {
    if (!value) return '';

    const date = new Date(normalizeStoredDate(value));

    if (!Number.isFinite(date.getTime())) {
        return '';
    }

    // Display scheduling values in UTC to avoid
    // browser timezone ambiguity.
    return date.toISOString().slice(0, 16);
}

export function parseScheduleInput(value) {
    if (!value) return null;

    const date = new Date(`${value}:00Z`);

    if (!Number.isFinite(date.getTime())) {
        return null;
    }

    return date.toISOString();
}

export function getCampaignDeliveryMetrics(data) {
    const deliveries = data?.deliveries ?? {};

    return [
        ['pending', 'Pending'],
        ['queued', 'Queued'],
        ['processing', 'Processing'],
        ['retryWait', 'Waiting for retry'],
        ['accepted', 'Provider accepted'],
        ['uncertain', 'Uncertain'],
        ['failed', 'Failed'],
        ['suppressed', 'Suppressed'],
        ['cancelled', 'Cancelled'],
    ].map(([key, label]) => ({
        key,
        label,
        value: deliveries[key] ?? null,
    }));
}