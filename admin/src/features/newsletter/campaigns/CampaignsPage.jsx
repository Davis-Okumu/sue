import {
    useState,
} from 'react';

import {
    marketingCampaignsApi,
} from '../marketing/marketing.api.js';

import {
    CAMPAIGN_STATUSES,
    MARKETING_RESTRICTION_MESSAGE,
} from '../marketing/marketing.constants.js';

import {
    formatMarketingDate,
    formatMarketingStatus,
} from '../marketing/marketing.utils.js';

import {
    buildCancellationPayload,
    buildDuplicatePayload,
} from './campaigns.validation.js';

import {
    canEditCampaign,
    canCancelCampaign,
} from './campaigns.utils.js';

import {
    useCampaigns,
    useCampaign,
    useCampaignMutation,
} from './useCampaigns.js';

import CampaignEditor from './CampaignEditor.jsx';
import CampaignPreview from './CampaignPreview.jsx';
import CampaignRecipients from './CampaignRecipients.jsx';
import CampaignAnalytics from './CampaignAnalytics.jsx';

import './CampaignsPage.css';

const INITIAL_FILTERS = {
    page: 1,
    limit: 25,
    search: '',
    status: '',
    campaignType: '',
};

function RestrictedDeliveryActions() {
    return (
        <section className="campaigns-page__panel">
            <h3>Campaign delivery</h3>

            <p>{MARKETING_RESTRICTION_MESSAGE}</p>

            <div className="campaigns-page__actions">
                <button type="button" disabled>
                    Approve
                </button>

                <button type="button" disabled>
                    Schedule
                </button>

                <button type="button" disabled>
                    Send now
                </button>

                <button type="button" disabled>
                    Send test email
                </button>
            </div>
        </section>
    );
}

function CampaignDetails({
    campaign,
    canManage,
    onEdit,
    onChanged,
    onClose,
}) {
    const [tab, setTab] = useState('details');
    const [action, setAction] = useState(null);
    const [value, setValue] = useState('');
    const [validationError, setValidationError] =
        useState(null);

    const mutation = useCampaignMutation();

    function openAction(next) {
        setAction(next);
        setValidationError(null);
        mutation.clearError();

        setValue(
            next === 'duplicate'
                ? `${campaign.name} (copy)`.slice(0, 150)
                : '',
        );
    }

    async function submitAction(event) {
        event.preventDefault();

        if (!canManage || mutation.busy) return;

        setValidationError(null);

        let payload;

        try {
            payload = action === 'duplicate'
                ? buildDuplicatePayload(value)
                : buildCancellationPayload(
                    campaign.revision,
                    value,
                );
        } catch (error) {
            setValidationError(error.message);
            return;
        }

        if (
            action === 'cancel'
            && !canCancelCampaign(campaign)
        ) {
            return;
        }

        const result = await mutation.execute(
            () => action === 'duplicate'
                ? marketingCampaignsApi.duplicate(
                    campaign.id,
                    payload,
                )
                : marketingCampaignsApi.cancel(
                    campaign.id,
                    payload,
                ),
        );

        if (result.success) {
            setAction(null);
            onChanged?.(result.data);
        }
    }

    return (
        <section className="campaigns-page__details">
            <header className="campaigns-page__header">
                <div>
                    <h2>{campaign.name}</h2>

                    <p>
                        {formatMarketingStatus(campaign.status)}
                        {' · '}
                        Revision {campaign.revision}
                    </p>
                </div>

                <div className="campaigns-page__actions">
                    {canManage && canEditCampaign(campaign) && (
                        <button
                            type="button"
                            disabled={mutation.busy}
                            onClick={onEdit}
                        >
                            Edit draft
                        </button>
                    )}

                    {canManage && (
                        <button
                            type="button"
                            disabled={mutation.busy}
                            onClick={() =>
                                openAction('duplicate')
                            }
                        >
                            Duplicate
                        </button>
                    )}

                    {canManage && canCancelCampaign(campaign) && (
                        <button
                            type="button"
                            className="campaigns-page__danger"
                            disabled={mutation.busy}
                            onClick={() =>
                                openAction('cancel')
                            }
                        >
                            Cancel campaign
                        </button>
                    )}

                    <button
                        type="button"
                        disabled={mutation.busy}
                        onClick={onClose}
                    >
                        Back to campaigns
                    </button>
                </div>
            </header>

            {action && (
                <form
                    className="campaigns-page__panel"
                    onSubmit={submitAction}
                >
                    <h3>
                        {action === 'duplicate'
                            ? 'Duplicate campaign'
                            : 'Confirm campaign cancellation'}
                    </h3>

                    <p>
                        {action === 'duplicate'
                            ? 'The copy starts as a new draft. Review its audience before approval.'
                            : 'Cancellation preserves campaign history and cannot recall already accepted emails.'}
                    </p>

                    <label>
                        {action === 'duplicate'
                            ? 'New campaign name'
                            : 'Cancellation reason'}

                        <input
                            required
                            maxLength={
                                action === 'duplicate'
                                    ? 150
                                    : 1000
                            }
                            value={value}
                            disabled={mutation.busy}
                            onChange={event =>
                                setValue(event.target.value)
                            }
                        />
                    </label>

                    {(validationError || mutation.error) && (
                        <p role="alert">
                            {validationError || mutation.error}
                        </p>
                    )}

                    <div className="campaigns-page__actions">
                        <button
                            type="submit"
                            disabled={mutation.busy}
                        >
                            {mutation.busy
                                ? 'Working...'
                                : 'Confirm'}
                        </button>

                        <button
                            type="button"
                            disabled={mutation.busy}
                            onClick={() => setAction(null)}
                        >
                            Close
                        </button>
                    </div>
                </form>
            )}

            <nav
                className="campaigns-page__tabs"
                aria-label="Campaign details"
            >
                {[
                    ['details', 'Details'],
                    ['preview', 'Preview'],
                    ['recipients', 'Recipients'],
                    ['analytics', 'Analytics'],
                    ['history', 'History'],
                ].map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={tab === id}
                        onClick={() => setTab(id)}
                    >
                        {label}
                    </button>
                ))}
            </nav>

            {tab === 'details' && (
                <>
                    <section className="campaigns-page__panel">
                        <h3>Campaign information</h3>

                        <dl className="campaigns-page__facts">
                            {[
                                ['Subject', campaign.subject],
                                ['Description', campaign.description],
                                ['Sender', campaign.senderName],
                                ['Sender email', campaign.senderEmail],
                                ['Reply-to', campaign.replyToEmail],
                                ['Audience', formatMarketingStatus(
                                    campaign.audienceType,
                                )],
                                ['Segment ID', campaign.segmentId],
                                ['Delivery preference',
                                    formatMarketingStatus(
                                        campaign.deliveryMode,
                                    )],
                                ['Preferred date',
                                    formatMarketingDate(
                                        campaign.scheduledAt,
                                    )],
                                ['Last updated',
                                    formatMarketingDate(
                                        campaign.updatedAt,
                                    )],
                            ].map(([label, content]) => (
                                <div key={label}>
                                    <dt>{label}</dt>
                                    <dd>{content || '—'}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>

                    <RestrictedDeliveryActions />
                </>
            )}

            {tab === 'preview' && (
                <section className="campaigns-page__panel">
                    {campaign.content ? (
                        <CampaignPreview
                            subject={campaign.subject}
                            previewText={campaign.previewText}
                            content={campaign.content}
                            design={campaign.design}
                        />
                    ) : (
                        <p>
                            This campaign uses inherited
                            template content. Open its draft
                            editor to request a saved preview.
                        </p>
                    )}
                </section>
            )}

            {tab === 'recipients' && (
                <section className="campaigns-page__panel">
                    <CampaignRecipients
                        key={campaign.id}
                        campaignId={campaign.id}
                    />
                </section>
            )}

            {tab === 'analytics' && (
                <section className="campaigns-page__panel">
                    <CampaignAnalytics
                        key={campaign.id}
                        campaignId={campaign.id}
                    />
                </section>
            )}

            {tab === 'history' && (
                <section className="campaigns-page__panel">
                    <h3>Campaign lifecycle history</h3>

                    {!campaign.history?.length && (
                        <p>No history records available.</p>
                    )}

                    {(campaign.history ?? []).map(
                        (entry, index) => (
                            <article
                                className="campaigns-page__history"
                                key={entry.id ?? index}
                            >
                                <strong>
                                    {formatMarketingStatus(
                                        entry.newStatus,
                                    )}
                                </strong>

                                <span>
                                    {formatMarketingDate(
                                        entry.createdAt,
                                    )}
                                </span>

                                <p>
                                    {entry.reason
                                        || entry.reasonCode
                                        || 'Status updated'}
                                </p>
                            </article>
                        ),
                    )}
                </section>
            )}
        </section>
    );
}

export default function CampaignsPage({
    enabled = true,
    canManage = false,
    templates = [],
    segments = [],
}) {
    const [filters, setFilters] =
        useState(INITIAL_FILTERS);

    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState(null);
    const [mode, setMode] = useState('list');

    const list = useCampaigns(
        filters,
        enabled && mode === 'list',
    );

    const details = useCampaign(
        selectedId,
        enabled && (
            mode === 'details' || mode === 'edit'
        ),
    );

    function changeFilter(key, value) {
        setFilters(current => ({
            ...current,
            [key]: value,
            page: 1,
        }));
    }

    function openCampaign(id) {
        setSelectedId(id);
        setMode('details');
    }

    function closeDetails() {
        setSelectedId(null);
        setMode('list');
        list.reload();
    }

    function saved(campaign) {
        if (campaign?.id) {
            setSelectedId(campaign.id);
            setMode('details');
            details.reload();
        } else {
            closeDetails();
        }

        list.reload();
    }

    if (!enabled) return null;

    if (mode === 'create' && canManage) {
        return (
            <CampaignEditor
                key="new-campaign"
                templates={templates}
                segments={segments}
                onSaved={saved}
                onClose={closeDetails}
            />
        );
    }

    if (mode === 'details' || mode === 'edit') {
        if (details.loading) {
            return <p role="status">Loading campaign...</p>;
        }

        if (details.error) {
            return (
                <section className="campaigns-page">
                    <p role="alert">{details.error}</p>

                    <div className="campaigns-page__actions">
                        <button
                            type="button"
                            onClick={details.reload}
                        >
                            Retry
                        </button>

                        <button
                            type="button"
                            onClick={closeDetails}
                        >
                            Back
                        </button>
                    </div>
                </section>
            );
        }

        if (!details.data) return null;

        if (
            mode === 'edit'
            && canManage
            && canEditCampaign(details.data)
        ) {
            return (
                <CampaignEditor
                    key={
                        `${details.data.id}:`
                        + `${details.data.revision}`
                    }
                    campaign={details.data}
                    templates={templates}
                    segments={segments}
                    onSaved={saved}
                    onClose={() => setMode('details')}
                />
            );
        }

        return (
            <CampaignDetails
                key={
                    `${details.data.id}:`
                    + `${details.data.revision}`
                }
                campaign={details.data}
                canManage={canManage}
                onEdit={() => setMode('edit')}
                onChanged={saved}
                onClose={closeDetails}
            />
        );
    }

    const rows = list.data?.items ?? [];
    const pagination = list.data?.pagination;

    return (
        <section className="campaigns-page">
            <header className="campaigns-page__header">
                <div>
                    <h2>Newsletter campaigns</h2>

                    <p>
                        Create, organize and preview your
                        marketing newsletters.
                    </p>
                </div>

                {canManage && (
                    <button
                        type="button"
                        className="campaigns-page__primary"
                        onClick={() => setMode('create')}
                    >
                        + New campaign
                    </button>
                )}
            </header>

            <div className="campaigns-page__notice">
                {MARKETING_RESTRICTION_MESSAGE}
            </div>

            <form
                className="campaigns-page__filters"
                onSubmit={event => {
                    event.preventDefault();
                    changeFilter('search', search);
                }}
            >
                <label>
                    Search campaigns

                    <input
                        value={search}
                        maxLength={100}
                        placeholder="Campaign name or subject"
                        onChange={event =>
                            setSearch(event.target.value)
                        }
                    />
                </label>

                <label>
                    Status

                    <select
                        value={filters.status}
                        onChange={event =>
                            changeFilter(
                                'status',
                                event.target.value,
                            )
                        }
                    >
                        <option value="">All statuses</option>

                        {CAMPAIGN_STATUSES.map(status => (
                            <option
                                key={status}
                                value={status}
                            >
                                {formatMarketingStatus(status)}
                            </option>
                        ))}
                    </select>
                </label>

                <label>
                    Campaign type

                    <select
                        value={filters.campaignType}
                        onChange={event =>
                            changeFilter(
                                'campaignType',
                                event.target.value,
                            )
                        }
                    >
                        <option value="">All types</option>
                        <option value="regular">Regular</option>
                        <option value="automated">Automated</option>
                    </select>
                </label>

                <button type="submit">Search</button>

                <button
                    type="button"
                    onClick={() => {
                        setSearch('');
                        setFilters(INITIAL_FILTERS);
                    }}
                >
                    Reset
                </button>

                <button
                    type="button"
                    onClick={list.reload}
                >
                    Refresh
                </button>
            </form>

            {list.loading && (
                <p role="status">Loading campaigns...</p>
            )}

            {list.error && (
                <div role="alert" className="campaigns-page__panel">
                    <p>{list.error}</p>

                    <button
                        type="button"
                        onClick={list.reload}
                    >
                        Retry
                    </button>
                </div>
            )}

            {!list.loading
                && !list.error
                && rows.length === 0
                && (
                    <div className="campaigns-page__empty">
                        <h3>No campaigns found</h3>

                        <p>
                            Create a newsletter or adjust
                            your search filters.
                        </p>
                    </div>
                )}

            {rows.length > 0 && (
                <div className="campaigns-page__table">
                    <table>
                        <thead>
                            <tr>
                                <th>Campaign</th>
                                <th>Status</th>
                                <th>Audience</th>
                                <th>Delivery</th>
                                <th>Updated</th>
                                <th>Actions</th>
                            </tr>
                        </thead>

                        <tbody>
                            {rows.map(row => (
                                <tr key={row.id}>
                                    <td>
                                        <strong>{row.name}</strong>

                                        <small>
                                            {row.subject
                                                || 'No subject'}
                                        </small>
                                    </td>

                                    <td>
                                        <span
                                            className={
                                                'campaigns-page__status '
                                                + `campaigns-page__status--${row.status}`
                                            }
                                        >
                                            {formatMarketingStatus(
                                                row.status,
                                            )}
                                        </span>
                                    </td>

                                    <td>
                                        {formatMarketingStatus(
                                            row.audienceType,
                                        )}
                                    </td>

                                    <td>
                                        {formatMarketingStatus(
                                            row.deliveryMode,
                                        )}
                                    </td>

                                    <td>
                                        {formatMarketingDate(
                                            row.updatedAt,
                                        )}
                                    </td>

                                    <td>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                openCampaign(row.id)
                                            }
                                        >
                                            View
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {pagination && (
                <footer className="campaigns-page__pagination">
                    <span>
                        {pagination.total} campaigns
                    </span>

                    <label>
                        Per page

                        <select
                            value={filters.limit}
                            onChange={event =>
                                changeFilter(
                                    'limit',
                                    Number(event.target.value),
                                )
                            }
                        >
                            {[10, 25, 50, 100].map(size => (
                                <option key={size} value={size}>
                                    {size}
                                </option>
                            ))}
                        </select>
                    </label>

                    <button
                        type="button"
                        disabled={!pagination.hasPrevious}
                        onClick={() =>
                            setFilters(current => ({
                                ...current,
                                page: Math.max(
                                    1,
                                    current.page - 1,
                                ),
                            }))
                        }
                    >
                        Previous
                    </button>

                    <span>Page {pagination.page}</span>

                    <button
                        type="button"
                        disabled={
                            !pagination.hasNext
                            || filters.page >= 10000
                        }
                        onClick={() =>
                            setFilters(current => ({
                                ...current,
                                page: current.page + 1,
                            }))
                        }
                    >
                        Next
                    </button>
                </footer>
            )}
        </section>
    );
}