import {
    withTransaction,
} from '../../../config/database.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

import {
    renderNewsletter,
} from '../shared/newsletter.renderer.js';

import {
    CAMPAIGN_DELIVERY_ENABLED,
} from '../shared/newsletter.constants.js';

import * as repository from './campaigns.repository.js';

import {
    scheduleCampaignLifecycle,
    cancelCampaignLifecycle,
} from '../queue/lifecycle.service.js';

import {
    queueApprovedCampaign,
} from '../queue/queue.service.js';

import {
    QUEUE_PREPARATION_ENABLED,
} from '../queue/queue.constants.js';

import {
    getCampaignAnalytics as getMarketingAnalytics,
} from '../analytics/analytics.service.js';

function conflict(message) {
    return new ApiError(409, message);
}

function requireAdmin(value) {
    if (!isUnsignedId(value)) {
        throw new ApiError(
            401,
            'Administrator authentication required.',
        );
    }

    return String(value);
}

async function requireCampaign(id) {
    const campaign = await repository.findCampaign(id);

    if (!campaign) {
        throw new ApiError(
            404,
            'Newsletter campaign not found.',
        );
    }

    return campaign;
}

async function requireDraft(
    connection,
    id,
    expectedRevision,
) {
    const campaign = await repository.lockCampaign(
        connection,
        id,
    );

    if (!campaign) {
        throw new ApiError(
            404,
            'Newsletter campaign not found.',
        );
    }

    if (campaign.status !== 'draft') {
        throw conflict('Only draft campaigns may be modified.');
    }

    if (campaign.campaignType !== 'regular') {
        throw conflict(
            'Automated campaigns are managed separately.',
        );
    }

    if (campaign.revision !== expectedRevision) {
        throw conflict(
            'The campaign has changed. Refresh and retry.',
        );
    }

    return campaign;
}

async function validateReferences(connection, input) {
    if (input.templateId && input.templateVersionId) {
        const version = await repository.findTemplateVersion(
            connection,
            input.templateId,
            input.templateVersionId,
        );

        if (
            !version
            || version.status !== 'published'
            || version.templateStatus !== 'published'
        ) {
            throw conflict(
                'Select an available published template version.',
            );
        }
    }

    if (input.audienceType === 'segment') {
        const segment = await repository.findSegment(
            connection,
            input.segmentId,
        );

        if (!segment || segment.status !== 'active') {
            throw conflict(
                'Select an active audience segment.',
            );
        }
    }
}

export const listCampaigns = repository.listCampaigns;

export async function getCampaign(id) {
    const campaign = await requireCampaign(id);

    const [history, snapshot] = await Promise.all([
        repository.listHistory(id),
        repository.findSnapshot(id),
    ]);

    return {
        ...campaign,
        history,
        snapshot,

        capabilities: {
            canEdit:
                campaign.status === 'draft'
                && campaign.campaignType === 'regular',

            canCancel:
                [
                    'draft',
                    'approved',
                    'scheduled',
                    'queued',
                    'sending',
                ].includes(campaign.status)
                && campaign.campaignType === 'regular',

            canApprove: false,
            canSchedule: false,
            canSend: false,
            canTest: false,

            deliveryEnabled:
                CAMPAIGN_DELIVERY_ENABLED,
        },
    };
}

export async function createCampaign(input, actor) {
    const adminId = requireAdmin(actor);

    const id = await withTransaction(async (connection) => {
        await validateReferences(connection, input);

        const campaignId = await repository.insertCampaign(
            connection,
            input,
            adminId,
        );

        await repository.insertHistory(connection, {
            campaignId,
            revision: 1,
            previousStatus: null,
            newStatus: 'draft',
            adminId,
            reasonCode: 'CAMPAIGN_CREATED',
        });

        return campaignId;
    });

    return getCampaign(id);
}

export async function updateCampaign(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        await requireDraft(
            connection,
            id,
            input.expectedRevision,
        );

        await validateReferences(connection, input);

        const updated = await repository.updateCampaign(
            connection,
            id,
            input,
            adminId,
        );

        if (!updated) {
            throw conflict(
                'The campaign could not be updated.',
            );
        }
    });

    return getCampaign(id);
}

export async function duplicateCampaign(id, input, actor) {
    const source = await requireCampaign(id);

    // A duplicate always starts as a regular draft.
    // Audience selection must be reviewed again.
    // Existing delivery state is never copied.

    return createCampaign({
        name: input.name,
        description: source.description,

        templateId: null,
        templateVersionId: null,

        subject: source.subject,
        previewText: source.previewText,
        content: source.content,
        design: source.design,

        senderName: source.senderName,
        senderEmail: source.senderEmail,
        replyToEmail: source.replyToEmail,

        audienceType: 'all_eligible',
        segmentId: null,

        deliveryMode: 'immediate',
        scheduledAt: null,
        scheduleTimezone: null,
    }, actor);
}

export async function previewCampaign(id) {
    return withTransaction(async (connection) => {
        const campaign = await repository.lockCampaign(
            connection,
            id,
        );

        if (!campaign) {
            throw new ApiError(
                404,
                'Newsletter campaign not found.',
            );
        }

        if (campaign.status !== 'draft') {
            throw conflict(
                'Historical campaign previews require the snapshot renderer.',
            );
        }

        let template = null;

        if (campaign.templateId && campaign.templateVersionId) {
            template = await repository.findTemplateVersion(
                connection,
                campaign.templateId,
                campaign.templateVersionId,
            );

            if (!template) {
                throw conflict(
                    'The selected template is unavailable.',
                );
            }
        }

        const content =
            campaign.content ?? template?.content;

        if (!content) {
            throw conflict(
                'Add campaign content or select a template.',
            );
        }

        const rendered = renderNewsletter({
            subject:
                campaign.subject || template?.subject || '',

            previewText:
                campaign.previewText
                ?? template?.previewText
                ?? null,

            content,

            design:
                campaign.design
                ?? template?.design
                ?? null,
        });

        return {
            ...rendered,
            campaignId: campaign.id,
            campaignRevision: campaign.revision,
            previewOnly: true,
            deliveryReady: false,
        };
    });
}

export async function cancelCampaign(id, input, actor) {
    const adminId = requireAdmin(actor);
    const campaign = await requireCampaign(id);

    if (campaign.campaignType !== 'regular') {
        throw conflict(
            'Automated campaigns are managed separately.',
        );
    }

    await cancelCampaignLifecycle({
        campaignId: id,
        expectedRevision: input.expectedRevision,
        adminId,
        reason: input.reason ?? null,
    });

    return getCampaign(id);
}

export async function deleteCampaign() {
    // Initial lifecycle history must be preserved.
    // Physical deletion is intentionally unavailable.

    throw conflict(
        'Campaign history is retained. Cancel the draft instead.',
    );
}

export async function approveCampaign(id, input, actor) {
    requireAdmin(actor);

    if (!QUEUE_PREPARATION_ENABLED) {
        throw new ApiError(
            503,
            'Campaign preparation is currently disabled.',
            { code: 'QUEUE_PREPARATION_DISABLED' },
        );
    }

    // Approval remains blocked until the application supplies
    // a verified transaction-scoped suppression checker.
    throw new ApiError(
        503,
        'Campaign consent infrastructure is not ready.',
        { code: 'CAMPAIGN_CONSENT_INFRASTRUCTURE_REQUIRED' },
    );
}

export async function scheduleCampaign(id, input, actor) {
    const adminId = requireAdmin(actor);

    if (
        !QUEUE_PREPARATION_ENABLED
        || !CAMPAIGN_DELIVERY_ENABLED
    ) {
        throw new ApiError(
            503,
            'Campaign scheduling is currently disabled.',
            { code: 'CAMPAIGN_SCHEDULING_DISABLED' },
        );
    }

    const campaign = await requireCampaign(id);

    if (campaign.campaignType !== 'regular') {
        throw conflict(
            'Automated campaigns are managed separately.',
        );
    }

    if (
        campaign.deliveryMode !== 'scheduled'
        || !campaign.scheduledAt
        || !campaign.scheduleTimezone
    ) {
        throw conflict(
            'Configure a valid schedule before approval.',
        );
    }

    const storedDate = String(campaign.scheduledAt);

    const scheduledAt = storedDate.includes('T')
        ? storedDate
        : `${storedDate.replace(' ', 'T')}Z`;

    await scheduleCampaignLifecycle({
        campaignId: id,
        expectedRevision: input.expectedRevision,
        adminId,
        scheduledAt,
        timezone: campaign.scheduleTimezone,
    });

    return getCampaign(id);
}

export async function sendCampaign(id, input, actor) {
    const adminId = requireAdmin(actor);

    if (
        !QUEUE_PREPARATION_ENABLED
        || !CAMPAIGN_DELIVERY_ENABLED
    ) {
        throw new ApiError(
            503,
            'Campaign delivery is currently disabled.',
            { code: 'CAMPAIGN_DELIVERY_DISABLED' },
        );
    }

    const campaign = await requireCampaign(id);

    if (campaign.campaignType !== 'regular') {
        throw conflict(
            'Automated campaigns are managed separately.',
        );
    }

    if (campaign.deliveryMode !== 'immediate') {
        throw conflict(
            'Scheduled campaigns must use the scheduling workflow.',
        );
    }

    await queueApprovedCampaign(
        id,
        input.expectedRevision,
        adminId,
    );

    return getCampaign(id);
}

export async function sendTestEmail() {
    throw conflict(
        'Test email delivery is not yet enabled.',
    );
}

export async function listCampaignRecipients(id, filters) {
    await requireCampaign(id);

    return repository.listRecipients(id, filters);
}

export async function getCampaignAnalytics(id) {
    await requireCampaign(id);

    const analytics = await getMarketingAnalytics(id);
    const counts = analytics.deliveries;

    return {
        campaignId: id,
        campaignStatus: analytics.campaign.status,

        recipients: analytics.recipients,

        deliveries: {
            pending: counts.pending ?? 0,
            queued: counts.queued ?? 0,
            processing: counts.processing ?? 0,
            retryWait: counts.retry_wait ?? 0,
            accepted: counts.accepted ?? 0,
            uncertain: counts.uncertain ?? 0,
            failed: counts.failed ?? 0,
            suppressed: counts.suppressed ?? 0,
            cancelled: counts.cancelled ?? 0,
        },

        events: analytics.events,
        metrics: analytics.metrics,
        measurement: analytics.measurement,

        providerEventAnalyticsAvailable: false,
        inboxDeliveryVerified: false,
    };
}
