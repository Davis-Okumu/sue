import { useState } from 'react';

import CampaignAnalytics from '../campaigns/CampaignAnalytics.jsx';

import {
    useCampaigns,
} from '../campaigns/useCampaigns.js';

import {
    formatMarketingStatus,
    formatMarketingDate,
} from './marketing.utils.js';

import MarketingDirectory from './MarketingDirectory.jsx';

import './MarketingAnalytics.css';

export default function MarketingAnalytics({
    enabled = true,
}) {
    const [selectedId, setSelectedId] = useState(null);

    const [filters, setFilters] = useState({
        page: 1,
        limit: 25,
        search: '',
        status: '',
        campaignType: '',
    });

    const directory = useCampaigns(
        filters,
        enabled && !selectedId,
    );

    if (!enabled) return null;

    return (
        <section className="marketing-analytics marketing-workspace">
            <header className="marketing-workspace__panel">
                <h2>Marketing analytics</h2>

                <p>
                    Review recorded campaign processing and delivery
                    statistics. Select a campaign to inspect its
                    available measurements.
                </p>

                <p className="marketing-analytics__notice">
                    Provider acceptance is not proof of inbox delivery.
                    Engagement tracking is currently restricted.
                    Missing measurements must not be interpreted as zero.
                </p>
            </header>

            {selectedId ? (
                <section className="marketing-workspace__panel">
                    <div className="marketing-workspace__actions">
                        <button
                            type="button"
                            onClick={() => setSelectedId(null)}
                        >
                            Back to campaign analytics
                        </button>

                        <span>Campaign reference: {selectedId}</span>
                    </div>

                    <CampaignAnalytics
                        key={selectedId}
                        campaignId={selectedId}
                        enabled
                    />
                </section>
            ) : (
                <MarketingDirectory
                    title="Campaign performance"
                    description="Select a campaign to view its recorded analytics."
                    request={directory}
                    filters={filters}
                    onFiltersChange={setFilters}
                    onSelect={setSelectedId}
                    canManage={false}
                    columns={[
                        { key: 'name', label: 'Campaign' },
                        {
                            key: 'status',
                            label: 'Status',
                            render: row =>
                                formatMarketingStatus(row.status),
                        },
                        {
                            key: 'updatedAt',
                            label: 'Updated',
                            render: row =>
                                formatMarketingDate(row.updatedAt),
                        },
                    ]}
                />
            )}
        </section>
    );
}