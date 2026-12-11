import { useState } from 'react';

import MarketingDirectory
    from '../marketing/MarketingDirectory.jsx';

import TemplateEditor from './TemplateEditor.jsx';

import {
    marketingTemplatesApi as api,
} from '../marketing/marketing.api.js';

import {
    TEMPLATE_STATUSES,
    TEMPLATE_CATEGORIES,
} from '../marketing/marketing.constants.js';

import {
    useCampaignRequest,
} from '../campaigns/useCampaigns.js';

import {
    formatMarketingStatus,
    formatMarketingDate,
} from '../marketing/marketing.utils.js';

import './TemplatesPage.css';

export default function TemplatesPage({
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
        category: '',
    });

    const directory = useCampaignRequest(
        signal => api.list(filters, signal),
        JSON.stringify(filters),
        enabled && !selectedId && !creating,
    );

    const detail = useCampaignRequest(
        signal => api.get(selectedId, signal),
        `template:${selectedId}`,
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
            <div className="templates-page">
                {!creating && detail.loading && <p>Loading template...</p>}

                {!creating && detail.error && (
                    <div role="alert">
                        <p>{detail.error}</p>
                        <button onClick={detail.reload}>Retry</button>
                        <button onClick={close}>Back</button>
                    </div>
                )}

                {(creating || detail.data) && (
                    <TemplateEditor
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
        <div className="templates-page">
            <div className="templates-page__filters">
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
                        {TEMPLATE_STATUSES.map(status => (
                            <option key={status} value={status}>
                                {formatMarketingStatus(status)}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    Category
                    <select
                        value={filters.category}
                        onChange={event => setFilters({
                            ...filters,
                            category: event.target.value,
                            page: 1,
                        })}
                    >
                        <option value="">All categories</option>
                        {TEMPLATE_CATEGORIES.map(category => (
                            <option key={category} value={category}>
                                {formatMarketingStatus(category)}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <MarketingDirectory
                title="Newsletter templates"
                description="Create and maintain reusable newsletter designs."
                request={directory}
                filters={filters}
                onFiltersChange={setFilters}
                canManage={canManage}
                createLabel="New template"
                onCreate={() => setCreating(true)}
                onSelect={setSelectedId}
                columns={[
                    { key: 'name', label: 'Template' },
                    {
                        key: 'category',
                        label: 'Category',
                        render: row => formatMarketingStatus(row.category),
                    },
                    {
                        key: 'status',
                        label: 'Status',
                        render: row => formatMarketingStatus(row.status),
                    },
                    {
                        key: 'updatedAt',
                        label: 'Updated',
                        render: row => formatMarketingDate(row.updatedAt),
                    },
                ]}
            />
        </div>
    );
}