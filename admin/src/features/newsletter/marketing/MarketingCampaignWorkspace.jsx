import CampaignsPage from '../campaigns/CampaignsPage.jsx';

import {
    marketingTemplatesApi,
    marketingAudiencesApi,
} from './marketing.api.js';

import {
    useCampaignRequest,
} from '../campaigns/useCampaigns.js';

import './MarketingCampaignWorkspace.css';

function readCollection(data, collectionName) {
    const rows =
        data?.items
        ?? data?.[collectionName]
        ?? (Array.isArray(data) ? data : null);

    if (!Array.isArray(rows)) {
        throw new Error(
            `Unrecognized ${collectionName} response.`,
        );
    }

    return rows;
}

async function loadDirectory(api, filters, collection, signal) {
    const result = [];
    const seen = new Set();

    for (let page = 1; page <= 100; page += 1) {
        const data = await api.list({
            ...filters,
            page,
            limit: 100,
        }, signal);

        const rows = readCollection(data, collection);

        for (const row of rows) {
            if (row?.id == null) {
                throw new Error('Invalid directory record.');
            }

            const id = String(row.id);

            if (!seen.has(id)) {
                seen.add(id);
                result.push(row);
            }
        }

        const pagination = data?.pagination;

        if (
            pagination?.hasNext === false
            || (
                Number.isFinite(Number(pagination?.totalPages))
                && page >= Number(pagination.totalPages)
            )
            || rows.length < 100
        ) {
            return result;
        }

        if (!pagination) {
            throw new Error('Directory pagination is unavailable.');
        }
    }

    throw new Error(
        'Directory exceeds the supported selection limit.',
    );
}

export default function MarketingCampaignWorkspace({
    enabled = true,
    canManage = false,
}) {
    const templates = useCampaignRequest(
        signal => loadDirectory(
            marketingTemplatesApi,
            { status: 'published' },
            'templates',
            signal,
        ),
        'marketing-published-templates',
        enabled,
    );

    const segments = useCampaignRequest(
        signal => loadDirectory(
            marketingAudiencesApi,
            { status: 'active' },
            'segments',
            signal,
        ),
        'marketing-active-segments',
        enabled,
    );

    if (!enabled) return null;

    const ready =
        !templates.loading
        && !segments.loading
        && !templates.error
        && !segments.error
        && Array.isArray(templates.data)
        && Array.isArray(segments.data);

    return (
        <section className="marketing-campaign-workspace">
            <div className="marketing-campaign-workspace__sources">
                <div>
                    <strong>Campaign resources</strong>

                    <p>
                        Published templates and active audience segments
                        are loaded from the administration API.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={templates.loading || segments.loading}
                    onClick={() => {
                        templates.reload();
                        segments.reload();
                    }}
                >
                    Refresh resources
                </button>
            </div>

            {(templates.loading || segments.loading) && (
                <p role="status">Loading campaign resources...</p>
            )}

            {templates.error && (
                <p role="alert">
                    Template resources: {templates.error}
                </p>
            )}

            {segments.error && (
                <p role="alert">
                    Audience resources: {segments.error}
                </p>
            )}

            {!ready && (
                <p>
                    Campaign editing is restricted until its resource
                    directories are available.
                </p>
            )}

            <CampaignsPage
                enabled
                canManage={canManage && ready}
                templates={
                    (templates.data ?? []).filter(
                        item => item.status === 'published',
                    )
                }
                segments={
                    (segments.data ?? []).filter(
                        item => item.status === 'active',
                    )
                }
            />
        </section>
    );
}