import { withTransaction } from '../../../config/database.js';

import * as repository from './analytics.repository.js';

function normalizeCount(value) {
    const count = Number(value);

    if (!Number.isSafeInteger(count) || count < 0) {
        throw new Error('INVALID_ANALYTICS_COUNT');
    }

    return count;
}

function mapStatuses(rows) {
    return Object.fromEntries(
        rows.map(row => [
            row.status,
            normalizeCount(row.total),
        ]),
    );
}

function percentage(numerator, denominator) {
    if (denominator === 0) return null;

    return Math.round(
        numerator / denominator * 10000,
    ) / 100;
}

export async function getCampaignAnalytics(campaignId) {
    return withTransaction(async connection => {
        const campaign = await repository.getCampaignIdentity(
            connection,
            campaignId,
        );

        if (!campaign) {
            throw new Error('CAMPAIGN_NOT_FOUND');
        }

        const recipients = mapStatuses(
            await repository.getRecipientStatistics(
                connection,
                campaignId,
            ),
        );

        const deliveries = mapStatuses(
            await repository.getDeliveryStatistics(
                connection,
                campaignId,
            ),
        );

        const eventRows = await repository.getEventStatistics(
            connection,
            campaignId,
        );

        const events = Object.fromEntries(
            eventRows.map(row => [
                row.eventType,
                {
                    total: normalizeCount(row.totalEvents),
                    unique: normalizeCount(row.uniqueDeliveries),
                },
            ]),
        );

        const accepted = deliveries.accepted ?? 0;
        const delivered = events.delivered?.unique ?? 0;
        const opened = events.opened?.unique ?? 0;
        const clicked = events.clicked?.unique ?? 0;

        return {
            campaign,
            recipients,
            deliveries,
            events,
            metrics: {
                providerAccepted: accepted,
                providerReportedDelivered: delivered,
                uncertain: deliveries.uncertain ?? 0,
                failed: deliveries.failed ?? 0,
                suppressed: deliveries.suppressed ?? 0,
                deliveryRate: percentage(delivered, accepted),
                openRate: percentage(opened, delivered),
                clickRate: percentage(clicked, delivered),
            },
            measurement: {
                inboxPlacementVerified: false,
                engagementTrackingEnabled: false,
                engagementMetricsProvisional: true,
                providerEventsMayArriveLater: true,
            },
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}
