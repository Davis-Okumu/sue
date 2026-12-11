import { useState } from 'react';

import {
    marketingAudiencesApi as api,
} from '../marketing/marketing.api.js';

import {
    useCampaignRequest,
    useCampaignMutation,
} from '../campaigns/useCampaigns.js';

import {
    buildMembershipPayload,
} from './audiences.validation.js';

import './SegmentMembers.css';

export default function SegmentMembers({
    segment,
    canManage = false,
    onChanged,
}) {
    const [page, setPage] = useState(1);
    const [ids, setIds] = useState('');
    const [operation, setOperation] = useState('add');
    const [confirmed, setConfirmed] = useState(false);

    const mutation = useCampaignMutation();

    const request = useCampaignRequest(
        signal => api.members(
            segment.id,
            { page, limit: 25 },
            signal,
        ),
        `members:${segment.id}:${segment.revision}:${page}`,
        segment.segmentType === 'static',
    );

    const rows = request.data?.items ?? request.data?.members;
    const pagination = request.data?.pagination;

    async function submit() {
        if (!confirmed) return;

        const result = await mutation.execute(() => {
            const payload = buildMembershipPayload(
                segment.revision,
                ids,
            );

            return operation === 'add'
                ? api.addMembers(segment.id, payload)
                : api.removeMembers(segment.id, payload);
        });

        if (result.success) {
            setIds('');
            setConfirmed(false);
            onChanged(result.data.segment);
            request.reload();
        }
    }

    if (segment.segmentType !== 'static') return null;

    return (
        <section className="marketing-workspace__panel segment-members">
            <h3>Static segment members</h3>

            {request.loading && <p>Loading members...</p>}

            {request.error && (
                <p role="alert">{request.error}</p>
            )}

            {Array.isArray(rows) && (
                <div className="segment-members__list">
                    {rows.map(member => (
                        <article key={member.subscriberId ?? member.id}>
                            <strong>
                                {member.email ?? 'Subscriber'}
                            </strong>

                            <span>
                                ID: {member.subscriberId ?? member.id}
                            </span>

                            <span>
                                {member.status ?? 'Status unavailable'}
                            </span>
                        </article>
                    ))}

                    {rows.length === 0 && <p>No members.</p>}
                </div>
            )}

            {request.data && !Array.isArray(rows) && (
                <p role="alert">Unrecognized membership response.</p>
            )}

            <div className="marketing-workspace__actions">
                <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage(value => value - 1)}
                >
                    Previous
                </button>

                <span>Page {page}</span>

                <button
                    type="button"
                    disabled={
                        pagination?.hasNext !== true
                        && !(Number(pagination?.totalPages) > page)
                    }
                    onClick={() => setPage(value => value + 1)}
                >
                    Next
                </button>
            </div>

            {canManage && segment.status !== 'archived' && (
                <>
                    <label>
                        Membership operation
                        <select
                            value={operation}
                            disabled={mutation.busy}
                            onChange={event => {
                                setOperation(event.target.value);
                                setConfirmed(false);
                            }}
                        >
                            <option value="add">Add members</option>
                            <option value="remove">Remove members</option>
                        </select>
                    </label>

                    <label>
                        Existing subscriber IDs
                        <textarea
                            rows={4}
                            value={ids}
                            disabled={mutation.busy}
                            onChange={event => {
                                setIds(event.target.value);
                                setConfirmed(false);
                            }}
                            placeholder="Comma-separated subscriber IDs"
                        />
                    </label>

                    <label className="segment-members__confirmation">
                        <input
                            type="checkbox"
                            checked={confirmed}
                            onChange={event =>
                                setConfirmed(event.target.checked)
                            }
                        />

                        Confirm membership changes
                    </label>

                    <button
                        type="button"
                        disabled={!confirmed || mutation.busy}
                        onClick={submit}
                    >
                        Apply membership changes
                    </button>

                    {mutation.error && (
                        <p role="alert">{mutation.error}</p>
                    )}
                </>
            )}

            <p>
                Adding a subscriber to a segment does not subscribe,
                resubscribe or change their marketing consent.
            </p>
        </section>
    );
}