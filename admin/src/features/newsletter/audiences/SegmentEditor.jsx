import { useState } from 'react';

import SegmentRuleBuilder from './SegmentRuleBuilder.jsx';
import SegmentMembers from './SegmentMembers.jsx';
import AudiencePreview from './AudiencePreview.jsx';

import {
    marketingAudiencesApi as api,
} from '../marketing/marketing.api.js';

import {
    useCampaignMutation,
} from '../campaigns/useCampaigns.js';

import {
    createSlug,
    revisionPayload,
} from '../marketing/marketing.forms.js';

import {
    createSegmentForm,
    buildSegmentPayload,
} from './audiences.validation.js';

import './SegmentEditor.css';

export default function SegmentEditor({
    record = null,
    canManage = false,
    onSaved,
    onClose,
}) {
    const [form, setForm] = useState(
        () => createSegmentForm(record),
    );

    const [confirmation, setConfirmation] = useState('');

    const mutation = useCampaignMutation();

    const editable = canManage
        && record?.status !== 'archived'
        && !mutation.busy;

    function update(key, value) {
        setForm(previous => ({
            ...previous,
            [key]: value,
        }));
    }

    async function run(operation) {
        const result = await mutation.execute(operation);

        if (result.success) {
            onSaved(result.data);
        }
    }

    return (
        <section className="marketing-workspace segment-editor">
            <div className="marketing-workspace__actions">
                <button
                    type="button"
                    disabled={mutation.busy}
                    onClick={onClose}
                >
                    Back to audiences
                </button>

                <strong>
                    {record ? record.name : 'Create audience segment'}
                </strong>
            </div>

            {mutation.error && (
                <p role="alert">{mutation.error}</p>
            )}

            <section className="marketing-workspace__panel">
                <h2>Segment information</h2>

                <label>
                    Name
                    <input
                        disabled={!editable}
                        maxLength={150}
                        value={form.name}
                        onChange={event => update('name', event.target.value)}
                    />
                </label>

                <label>
                    Slug
                    <input
                        disabled={!editable}
                        maxLength={160}
                        value={form.slug}
                        onChange={event => update('slug', event.target.value)}
                    />
                </label>

                <button
                    type="button"
                    disabled={!editable}
                    onClick={() => update('slug', createSlug(form.name))}
                >
                    Generate slug
                </button>

                <label>
                    Description
                    <textarea
                        disabled={!editable}
                        maxLength={1000}
                        value={form.description}
                        onChange={event =>
                            update('description', event.target.value)
                        }
                    />
                </label>

                <label>
                    Segment type
                    <select
                        disabled={!editable || Boolean(record)}
                        value={form.segmentType}
                        onChange={event =>
                            update('segmentType', event.target.value)
                        }
                    >
                        <option value="static">Static membership</option>
                        <option value="dynamic">Dynamic rules</option>
                    </select>
                </label>

                {form.segmentType === 'dynamic' && (
                    <SegmentRuleBuilder
                        rules={form.rules}
                        disabled={!editable}
                        onChange={value => update('rules', value)}
                    />
                )}

                <button
                    type="button"
                    data-primary="true"
                    disabled={!editable}
                    onClick={() => run(() => {
                        const payload = buildSegmentPayload(form, record);

                        return record
                            ? api.update(record.id, payload)
                            : api.create(payload);
                    })}
                >
                    {record ? 'Save segment' : 'Create segment'}
                </button>
            </section>

            {record && (
                <>
                    <AudiencePreview
                        key={`${record.id}:${record.revision}`}
                        segment={record}
                    />

                    <SegmentMembers
                        segment={record}
                        canManage={canManage}
                        onChanged={onSaved}
                    />

                    {editable && (
                        <section className="marketing-workspace__panel">
                            <h3>Segment lifecycle</h3>

                            <label>
                                Type ACTIVATE or ARCHIVE to confirm
                                <input
                                    value={confirmation}
                                    onChange={event =>
                                        setConfirmation(event.target.value)
                                    }
                                />
                            </label>

                            <div className="marketing-workspace__actions">
                                <button
                                    type="button"
                                    disabled={
                                        record.status !== 'draft'
                                        || confirmation !== 'ACTIVATE'
                                    }
                                    onClick={() => run(() =>
                                        api.activate(
                                            record.id,
                                            revisionPayload(record.revision),
                                        )
                                    )}
                                >
                                    Activate saved segment
                                </button>

                                <button
                                    type="button"
                                    disabled={confirmation !== 'ARCHIVE'}
                                    onClick={() => run(() =>
                                        api.archive(
                                            record.id,
                                            revisionPayload(record.revision),
                                        )
                                    )}
                                >
                                    Archive segment
                                </button>
                            </div>
                        </section>
                    )}
                </>
            )}
        </section>
    );
}