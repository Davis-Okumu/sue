import { withTransaction } from '../../../config/database.js';

import {
    CAMPAIGN_DELIVERY_ENABLED,
} from '../shared/newsletter.constants.js';

import {
    QUEUE_PREPARATION_ENABLED,
} from './queue.constants.js';

import * as lifecycle from './lifecycle.repository.js';
import * as repository from './queue.repository.js';

function requireQueueEnabled() {
    if (!QUEUE_PREPARATION_ENABLED || !CAMPAIGN_DELIVERY_ENABLED) {
        throw new Error('CAMPAIGN_QUEUE_DISABLED');
    }
}

export async function queueApprovedCampaign(
    campaignId,
    expectedRevision,
    adminId,
) {
    requireQueueEnabled();

    return withTransaction(async connection => {
        const campaign = await lifecycle.lockCampaign(
            connection,
            campaignId,
        );

        if (
            !campaign
            || campaign.status !== 'approved'
            || Number(campaign.revision) !== expectedRevision
        ) {
            throw new Error('CAMPAIGN_QUEUE_CONFLICT');
        }

        const queued = await repository.queuePendingDeliveries(
            connection,
            campaignId,
        );

        if (queued < 1) {
            throw new Error('NO_PREPARED_DELIVERIES');
        }

        const updated = await lifecycle.transitionCampaign(
            connection,
            campaign,
            'queued',
            { adminId },
        );

        return { ...updated, queued };
    });
}

export async function activateScheduledCampaigns(limit = 20) {
    requireQueueEnabled();

    return withTransaction(async connection => {
        const campaigns = await repository.listDueCampaigns(
            connection,
            limit,
        );

        const results = [];

        for (const campaign of campaigns) {
            const queued = await repository.queuePendingDeliveries(
                connection,
                campaign.id,
            );

            if (queued === 0) {
                results.push(
                    await lifecycle.transitionCampaign(
                        connection,
                        campaign,
                        'failed',
                        { reasonCode: 'NO_PREPARED_DELIVERIES' },
                    ),
                );

                continue;
            }

            results.push({
                ...await lifecycle.transitionCampaign(
                    connection,
                    campaign,
                    'queued',
                ),
                queued,
            });
        }

        return results;
    });
}

export async function startCampaignProcessing(campaignId) {
    requireQueueEnabled();

    return withTransaction(async connection => {
        const campaign = await lifecycle.lockCampaign(
            connection,
            campaignId,
        );

        if (!campaign || campaign.status !== 'queued') {
            throw new Error('CAMPAIGN_NOT_QUEUED');
        }

        return lifecycle.transitionCampaign(
            connection,
            campaign,
            'sending',
        );
    });
}

export async function claimDelivery(campaignId, workerId) {
    requireQueueEnabled();

    return withTransaction(connection =>
        repository.claimNextDelivery(
            connection,
            campaignId,
            workerId,
        ),
    );
}
