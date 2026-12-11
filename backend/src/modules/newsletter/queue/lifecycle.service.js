import { withTransaction } from '../../../config/database.js';
import { ApiError } from '../../../utils/api-error.js';
import { isUnsignedId } from '../shared/newsletter.security.js';

import {
    QUEUE_PREPARATION_ENABLED,
} from './queue.constants.js';

import {
    prepareCampaignWithinTransaction,
} from './recipients.service.js';

import * as repository from './lifecycle.repository.js';

function conflict(message, code) {
    return new ApiError(409, message, { code });
}

function validateInput(input) {
    if (
        !isUnsignedId(input.campaignId)
        || !isUnsignedId(input.adminId)
        || !Number.isSafeInteger(input.expectedRevision)
        || input.expectedRevision < 1
    ) {
        throw new ApiError(400, 'Invalid campaign operation.', {
            code: 'INVALID_CAMPAIGN_OPERATION',
        });
    }
}

async function requireCampaign(connection, input) {
    const campaign = await repository.lockCampaign(
        connection,
        input.campaignId,
    );

    if (!campaign) {
        throw new ApiError(404, 'Campaign not found.', {
            code: 'CAMPAIGN_NOT_FOUND',
        });
    }

    if (Number(campaign.revision) !== input.expectedRevision) {
        throw conflict(
            'Campaign has changed. Refresh and try again.',
            'CAMPAIGN_REVISION_CONFLICT',
        );
    }

    return campaign;
}

export async function approveCampaignLifecycle(input) {
    validateInput(input);

    if (!QUEUE_PREPARATION_ENABLED) {
        throw new ApiError(503, 'Campaign preparation is disabled.', {
            code: 'QUEUE_PREPARATION_DISABLED',
        });
    }

    return withTransaction(async connection => {
        const campaign = await requireCampaign(connection, input);

        if (campaign.status !== 'draft') {
            throw conflict(
                'Only draft campaigns can be approved.',
                'CAMPAIGN_NOT_DRAFT',
            );
        }

        const preparation = await prepareCampaignWithinTransaction(
            connection,
            input,
        );

        const updated = await repository.transitionCampaign(
            connection,
            campaign,
            'approved',
            { adminId: input.adminId },
        );

        return {
            ...updated,
            preparation,
            deliveryAuthorized: false,
        };
    }, { isolationLevel: 'REPEATABLE READ' });
}

export async function scheduleCampaignLifecycle(input) {
    validateInput(input);

    if (!QUEUE_PREPARATION_ENABLED) {
        throw new ApiError(503, 'Campaign scheduling is disabled.', {
            code: 'QUEUE_PREPARATION_DISABLED',
        });
    }

    const scheduledAt = new Date(input.scheduledAt);

    if (
        !Number.isFinite(scheduledAt.getTime())
        || scheduledAt.getTime() <= Date.now()
    ) {
        throw new ApiError(400, 'A future schedule is required.', {
            code: 'INVALID_CAMPAIGN_SCHEDULE',
        });
    }

    const timezone = input.timezone ?? 'Africa/Nairobi';

    try {
        new Intl.DateTimeFormat('en', { timeZone: timezone });
    } catch {
        throw new ApiError(400, 'Invalid timezone.', {
            code: 'INVALID_TIMEZONE',
        });
    }

    return withTransaction(async connection => {
        const campaign = await requireCampaign(connection, input);

        if (campaign.status !== 'approved') {
            throw conflict(
                'Campaign approval is required.',
                'CAMPAIGN_APPROVAL_REQUIRED',
            );
        }

        return repository.transitionCampaign(
            connection,
            campaign,
            'scheduled',
            {
                adminId: input.adminId,
                scheduledAt: scheduledAt.toISOString()
                    .slice(0, 23)
                    .replace('T', ' '),
                timezone,
            },
        );
    });
}

export async function cancelCampaignLifecycle(input) {
    validateInput(input);

    return withTransaction(async connection => {
        const campaign = await requireCampaign(connection, input);

        if (['completed', 'failed', 'cancelled'].includes(campaign.status)) {
            throw conflict(
                'Campaign is already terminal.',
                'CAMPAIGN_TERMINAL',
            );
        }

        const updated = await repository.transitionCampaign(
            connection,
            campaign,
            'cancelled',
            {
                adminId: input.adminId,
                reason: input.reason ?? null,
            },
        );

        const cancelledDeliveries =
            await repository.cancelOutstandingDeliveries(
                connection,
                campaign.id,
            );

        return {
            ...updated,
            cancelledDeliveries,
            inFlightDeliveriesMayComplete: true,
        };
    });
}
