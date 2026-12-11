import {
    formatMarketingCount,
    formatMarketingStatus,
} from '../marketing/marketing.utils.js';

import {
    getCampaignDeliveryMetrics,
} from './campaigns.utils.js';

import {
    useCampaignAnalytics,
} from './useCampaigns.js';

import './CampaignAnalytics.css';

export default function CampaignAnalytics({
    campaignId,
    enabled = true,
}) {
    const request = useCampaignAnalytics(
        campaignId,
        enabled,
    );

    const data = request.data;

    const metrics = data
        ? getCampaignDeliveryMetrics(data)
        : [];

    return (
        <section className="campaign-analytics">
            <header>
                <div>
                    <h3>Campaign analytics</h3>

                    <p>
                        Recorded delivery processing statistics.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={request.loading}
                    onClick={request.reload}
                >
                    Refresh
                </button>
            </header>

            {request.loading && (
                <p role="status">Loading analytics...</p>
            )}

            {request.error && (
                <p role="alert">{request.error}</p>
            )}

            {data && (
                <>
                    <p>
                        Campaign status:
                        {' '}
                        {formatMarketingStatus(
                            data.campaignStatus,
                        )}
                    </p>

                    <div className="campaign-analytics__grid">
                        {metrics.map(metric => (
                            <article key={metric.key}>
                                <span>{metric.label}</span>

                                <strong>
                                    {formatMarketingCount(
                                        metric.value,
                                    )}
                                </strong>
                            </article>
                        ))}
                    </div>

                    <div className="campaign-analytics__notice">
                        <strong>Measurement limitations</strong>

                        <p>
                            Provider acceptance is not proof
                            of inbox delivery.
                        </p>

                        <p>
                            Provider event analytics:
                            {' '}
                            {data.providerEventAnalyticsAvailable
                                === true
                                ? 'Available'
                                : 'Not available'}
                        </p>

                        <p>
                            Open and click tracking is disabled.
                            Unavailable metrics are not treated
                            as zero.
                        </p>
                    </div>
                </>
            )}
        </section>
    );
}