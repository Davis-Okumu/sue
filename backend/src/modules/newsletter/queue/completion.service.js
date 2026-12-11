import { withTransaction } from '../../../config/database.js';

import {
    lockCampaign,
    transitionCampaign,
    getDeliveryCounts,
} from './lifecycle.repository.js';

const ACTIVE_STATUSES = Object.freeze([
    'pending',
    'queued',
    'processing',
    'retry_wait',
]);

export async function inspectCampaignCompletion(campaignId) {
    return withTransaction(async connection => {
        const campaign = await lockCampaign(
            connection,
            campaignId,
        );

        if (!campaign) {
            throw new Error('CAMPAIGN_NOT_FOUND');
        }

        const counts = await getDeliveryCounts(
            connection,
            campaignId,
        );

        const total = Object.values(counts)
            .reduce((sum, count) => sum + count, 0);

        const active = ACTIVE_STATUSES.reduce(
            (sum, status) => sum + (counts[status] ?? 0),
            0,
        );

        return {
            campaignId,
            status: campaign.status,
            total,
            active,
            uncertain: counts.uncertain ?? 0,
            counts,
            canComplete:
                campaign.status === 'sending'
                && total > 0
                && active === 0
                && (counts.uncertain ?? 0) === 0,
        };
    });
}

export async function finalizeCampaignProcessing(campaignId) {
    return withTransaction(async connection => {
        const campaign = await lockCampaign(
            connection,
            campaignId,
        );

        if (!campaign || campaign.status !== 'sending') {
            return {
                changed: false,
                code: 'CAMPAIGN_NOT_SENDING',
            };
        }

        const counts = await getDeliveryCounts(
            connection,
            campaignId,
        );

        const total = Object.values(counts)
            .reduce((sum, count) => sum + count, 0);

        if (total === 0) {
            return {
                changed: false,
                code: 'CAMPAIGN_DELIVERIES_MISSING',
            };
        }

        if (ACTIVE_STATUSES.some(status => counts[status] > 0)) {
            return {
                changed: false,
                code: 'DELIVERIES_STILL_ACTIVE',
            };
        }

        if ((counts.uncertain ?? 0) > 0) {
            return {
                changed: false,
                code: 'DELIVERY_RECONCILIATION_REQUIRED',
            };
        }

        const accepted = counts.accepted ?? 0;

        const nextStatus = accepted > 0
            ? 'completed'
            : 'failed';

        const updated = await transitionCampaign(
            connection,
            campaign,
            nextStatus,
            {
                reasonCode: accepted > 0
                    ? 'CAMPAIGN_PROCESSING_FINISHED'
                    : 'NO_DELIVERIES_ACCEPTED',
            },
        );

        return {
            changed: true,
            ...updated,
            counts,
            inboxDeliveryVerified: false,
        };
    });
}
