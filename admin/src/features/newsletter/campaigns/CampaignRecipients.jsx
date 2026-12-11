import {
    useState,
} from 'react';

import {
    formatMarketingStatus,
    formatMarketingDate,
    formatMarketingCount,
} from '../marketing/marketing.utils.js';

import {
    useCampaignRecipients,
} from './useCampaigns.js';

import './CampaignRecipients.css';

export default function CampaignRecipients({
    campaignId,
    enabled = true,
}) {
    const [page, setPage] = useState(1);

    const request = useCampaignRecipients(
        campaignId,
        page,
        enabled,
    );

    const items = request.data?.items ?? [];
    const pagination = request.data?.pagination;

    return (
        <section className="campaign-recipients">
            <header>
                <div>
                    <h3>Campaign recipients</h3>

                    <p>
                        Prepared recipient records.
                        Eligibility is checked again before
                        delivery.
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
                <p role="status">Loading recipients...</p>
            )}

            {request.error && (
                <p role="alert">{request.error}</p>
            )}

            {!request.loading
                && !request.error
                && items.length === 0
                && (
                    <div className="campaign-recipients__empty">
                        No prepared recipients are available.
                        This does not mean the selected audience
                        has no subscribers.
                    </div>
                )}

            {items.length > 0 && (
                <div className="campaign-recipients__table">
                    <table>
                        <thead>
                            <tr>
                                <th>Subscriber ID</th>
                                <th>Status</th>
                                <th>Selection source</th>
                                <th>Eligibility checked</th>
                                <th>Exclusion reason</th>
                            </tr>
                        </thead>

                        <tbody>
                            {items.map(item => (
                                <tr key={item.id}>
                                    <td>{item.subscriberId}</td>

                                    <td>
                                        {formatMarketingStatus(
                                            item.status,
                                        )}
                                    </td>

                                    <td>
                                        {formatMarketingStatus(
                                            item.selectionSource,
                                        )}
                                    </td>

                                    <td>
                                        {formatMarketingDate(
                                            item.eligibilityCheckedAt,
                                        )}
                                    </td>

                                    <td>
                                        {item.exclusionCode
                                            ? formatMarketingStatus(
                                                item.exclusionCode,
                                            )
                                            : '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {pagination && (
                <footer>
                    <span>
                        {formatMarketingCount(
                            pagination.total,
                        )} records
                    </span>

                    <button
                        type="button"
                        disabled={
                            request.loading
                            || !pagination.hasPrevious
                        }
                        onClick={() =>
                            setPage(value =>
                                Math.max(1, value - 1),
                            )
                        }
                    >
                        Previous
                    </button>

                    <span>
                        Page {pagination.page}
                    </span>

                    <button
                        type="button"
                        disabled={
                            request.loading
                            || !pagination.hasNext
                        }
                        onClick={() =>
                            setPage(value => value + 1)
                        }
                    >
                        Next
                    </button>
                </footer>
            )}
        </section>
    );
}