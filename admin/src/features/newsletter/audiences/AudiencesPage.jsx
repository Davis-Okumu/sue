import { useState } from 'react';

import MarketingDirectory
    from '../marketing/MarketingDirectory.jsx';

import SegmentEditor from './SegmentEditor.jsx';
import AudiencePreview from './AudiencePreview.jsx';

import {
    marketingAudiencesApi as api,
} from '../marketing/marketing.api.js';

import {
    SEGMENT_STATUSES,
    SEGMENT_TYPES,
} from '../marketing/marketing.constants.js';

import {
    formatMarketingStatus,
    formatMarketingDate,
} from '../marketing/marketing.utils.js';

import {
    useCampaignRequest,
} from '../campaigns/useCampaigns.js';

import './AudiencesPage.css';

export default function AudiencesPage({
    enabled = true,
    canManage = false,
}) {
    const [selectedId, setSelectedId] = useState(null);
    const [creating, setCreating] = useState(false);

    const [filters, setFilters] = useState({
        page: 1,
        limit: 25,
        search: '',
        status: '',
        segmentType: '',
    });

    const directory = useCampaignRequest(
        signal => api.list(filters, signal),
        JSON.stringify(filters),
        enabled && !selectedId && !creating,
    );

    const detail = useCampaignRequest(
        signal => api.get(selectedId, signal),
        `segment:${selectedId}`,
        enabled && Boolean(selectedId),
    );

    function saved(record) {
        setCreating(false);
        setSelectedId(record.id);
        detail.reload();
        directory.reload();
    }

    function close() {
        setCreating(false);
        setSelectedId(null);
        directory.reload();
    }

    if (!enabled) return null;

    if (creating || selectedId) {
        return (
            <div className="audiences-page">
                {!creating && detail.loading && <p>Loading segment...</p>}

                {!creating && detail.error && (
                    <div role="alert">
                        <p>{detail.error}</p>
                        <button onClick={detail.reload}>Retry</button>
                        <button onClick={close}>Back</button>
                    </div>
                )}

                {(creating || detail.data) && (
                    <SegmentEditor
                        key={creating
                            ? 'new'
                            : `${detail.data.id}:${detail.data.revision}`}
                        record={creating ? null : detail.data}
                        canManage={canManage}
                        onSaved={saved}
                        onClose={close}
                    />
                )}
            </div>
        );
    }

    return (
        <div className="audiences-page marketing-workspace">
            <AudiencePreview />

            <div className="audiences-page__filters">
                <label>
                    Status
                    <select
                        value={filters.status}
                        onChange={event => setFilters({
                            ...filters,
                            status: event.target.value,
                            page: 1,
                        })}
                    >
                        <option value="">All statuses</option>
                        {SEGMENT_STATUSES.map(status => (
                            <option key={status} value={status}>
                                {formatMarketingStatus(status)}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    Segment type
                    <select
                        value={filters.segmentType}
                        onChange={event => setFilters({
                            ...filters,
                            segmentType: event.target.value,
                            page: 1,
                        })}
                    >
                        <option value="">All types</option>
                        {SEGMENT_TYPES.map(type => (
                            <option key={type} value={type}>
                                {formatMarketingStatus(type)}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <MarketingDirectory
                title="Audience segments"
                description="Organize subscribers without changing their consent."
                request={directory}
                filters={filters}
                onFiltersChange={setFilters}
                canManage={canManage}
                createLabel="New segment"
                onCreate={() => setCreating(true)}
                onSelect={setSelectedId}
                columns={[
                    { key: 'name', label: 'Segment' },
                    {
                        key: 'segmentType',
                        label: 'Type',
                        render: row =>
                            formatMarketingStatus(row.segmentType),
                    },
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
        </div>
    );
}