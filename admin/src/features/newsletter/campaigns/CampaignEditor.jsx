import {
    useState,
} from 'react';

import {
    marketingCampaignsApi,
} from '../marketing/marketing.api.js';

import {
    buildCampaignPayload,
    DEFAULT_CAMPAIGN_DESIGN,
} from './campaigns.validation.js';

import {
    campaignToForm,
    formatScheduleInput,
    parseScheduleInput,
} from './campaigns.utils.js';

import {
    useCampaignMutation,
} from './useCampaigns.js';

import CampaignContentBuilder
    from './CampaignContentBuilder.jsx';

import CampaignPreview
    from './CampaignPreview.jsx';

import './CampaignEditor.css';

function Field({
    label,
    value,
    onChange,
    disabled,
    type = 'text',
    maximum,
    required = false,
}) {
    return (
        <label className="campaign-editor__field">
            <span>{label}</span>

            <input
                type={type}
                value={value ?? ''}
                maxLength={maximum}
                required={required}
                disabled={disabled}
                onChange={event =>
                    onChange(event.target.value)
                }
            />
        </label>
    );
}

export default function CampaignEditor({
    campaign = null,
    templates = [],
    segments = [],
    onSaved,
    onClose,
}) {
    const [form, setForm] = useState(
        () => campaignToForm(campaign),
    );

    const [validationError, setValidationError] =
        useState(null);

    const [dirty, setDirty] = useState(false);

    const [previewText, setPreviewText] =
        useState(null);

    const mutation = useCampaignMutation();

    function update(key, value) {
        setDirty(true);
        setPreviewText(null);

        setForm(current => ({
            ...current,
            [key]: value,
        }));
    }

    function selectTemplate(value) {
        const template = templates.find(
            item => item.id === value,
        );

        setDirty(true);
        setPreviewText(null);

        setForm(current => ({
            ...current,
            templateId: template?.id ?? null,
            templateVersionId:
                template?.publishedVersionId ?? null,
            content: template
                ? null
                : {
                    schemaVersion: 1,
                    blocks: [],
                },
            design: template
                ? null
                : { ...DEFAULT_CAMPAIGN_DESIGN },
        }));
    }

    function changeAudience(value) {
        setDirty(true);

        setForm(current => ({
            ...current,
            audienceType: value,
            segmentId: null,
        }));
    }

    function changeDeliveryMode(value) {
        setDirty(true);

        setForm(current => ({
            ...current,
            deliveryMode: value,
            scheduledAt: null,
            scheduleTimezone:
                value === 'scheduled'
                    ? 'Africa/Nairobi'
                    : null,
        }));
    }

    async function save(event) {
        event.preventDefault();

        setValidationError(null);

        let payload;

        try {
            payload = buildCampaignPayload(
                form,
                campaign?.revision,
            );

            // Preserve template-based design inheritance.
            if (form.design === null) {
                payload.design = null;
            }
        } catch (error) {
            setValidationError(error.message);
            return;
        }

        const result = await mutation.execute(
            () => campaign
                ? marketingCampaignsApi.update(
                    campaign.id,
                    payload,
                )
                : marketingCampaignsApi.create(
                    payload,
                ),
        );

        if (result.success) {
            setDirty(false);
            onSaved?.(result.data);
        }
    }

    async function loadServerPreview() {
        if (!campaign || dirty) return;

        const result = await mutation.execute(
            () => marketingCampaignsApi.preview(
                campaign.id,
            ),
        );

        if (result.success) {
            const text =
                result.data?.text
                ?? result.data?.textContent
                ?? null;

            setPreviewText(
                typeof text === 'string'
                    ? text
                    : 'Server preview returned no plain text.',
            );
        }
    }

    function close() {
        if (
            dirty
            && !window.confirm(
                'Discard unsaved campaign changes?',
            )
        ) {
            return;
        }

        onClose?.();
    }

    const disabled = mutation.busy;

    return (
        <section className="campaign-editor">
            <header className="campaign-editor__header">
                <div>
                    <h2>
                        {campaign
                            ? 'Edit newsletter campaign'
                            : 'Create newsletter campaign'}
                    </h2>

                    <p>
                        Save a draft before preparing delivery.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={disabled}
                    onClick={close}
                >
                    Close editor
                </button>
            </header>

            {(validationError || mutation.error) && (
                <div
                    role="alert"
                    className="campaign-editor__error"
                >
                    {validationError || mutation.error}
                </div>
            )}

            <form onSubmit={save}>
                <div className="campaign-editor__layout">
                    <div className="campaign-editor__main">
                        <section className="campaign-editor__panel">
                            <h3>Campaign details</h3>

                            <Field
                                label="Internal campaign name"
                                value={form.name}
                                maximum={150}
                                required
                                disabled={disabled}
                                onChange={value =>
                                    update('name', value)
                                }
                            />

                            <label className="campaign-editor__field">
                                <span>Description</span>

                                <textarea
                                    rows={3}
                                    maxLength={1000}
                                    value={form.description}
                                    disabled={disabled}
                                    onChange={event =>
                                        update(
                                            'description',
                                            event.target.value,
                                        )
                                    }
                                />
                            </label>

                            <Field
                                label="Email subject"
                                value={form.subject}
                                maximum={255}
                                disabled={disabled}
                                onChange={value =>
                                    update('subject', value)
                                }
                            />

                            <Field
                                label="Inbox preview text"
                                value={form.previewText}
                                maximum={255}
                                disabled={disabled}
                                onChange={value =>
                                    update('previewText', value)
                                }
                            />
                        </section>

                        <section className="campaign-editor__panel">
                            <h3>Newsletter template</h3>

                            <label className="campaign-editor__field">
                                <span>Published template</span>

                                <select
                                    value={form.templateId ?? ''}
                                    disabled={disabled}
                                    onChange={event =>
                                        selectTemplate(
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value="">
                                        Create custom content
                                    </option>

                                    {form.templateId
                                        && !templates.some(
                                            item =>
                                                item.id ===
                                                form.templateId,
                                        )
                                        && (
                                            <option
                                                value={form.templateId}
                                            >
                                                Existing template
                                            </option>
                                        )}

                                    {templates
                                        .filter(item =>
                                            item.publishedVersionId,
                                        )
                                        .map(item => (
                                            <option
                                                key={item.id}
                                                value={item.id}
                                            >
                                                {item.name}
                                            </option>
                                        ))}
                                </select>
                            </label>

                            {form.templateId && (
                                <p>
                                    Published template version:
                                    {' '}
                                    {form.templateVersionId}
                                </p>
                            )}

                            {form.content === null && (
                                <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() =>
                                        update('content', {
                                            schemaVersion: 1,
                                            blocks: [],
                                        })
                                    }
                                >
                                    Override template content
                                </button>
                            )}

                            {form.content !== null && (
                                <CampaignContentBuilder
                                    content={form.content}
                                    design={form.design}
                                    disabled={disabled}
                                    onContentChange={value =>
                                        update('content', value)
                                    }
                                    onDesignChange={value =>
                                        update('design', value)
                                    }
                                />
                            )}
                        </section>

                        <section className="campaign-editor__panel">
                            <h3>Sender information</h3>

                            <Field
                                label="Sender name"
                                value={form.senderName}
                                maximum={150}
                                disabled={disabled}
                                onChange={value =>
                                    update('senderName', value)
                                }
                            />

                            <Field
                                label="Sender email"
                                type="email"
                                value={form.senderEmail}
                                maximum={254}
                                disabled={disabled}
                                onChange={value =>
                                    update('senderEmail', value)
                                }
                            />

                            <Field
                                label="Reply-to email"
                                type="email"
                                value={form.replyToEmail}
                                maximum={254}
                                disabled={disabled}
                                onChange={value =>
                                    update('replyToEmail', value)
                                }
                            />

                            <p>
                                Sender identity must be verified
                                before live delivery is enabled.
                            </p>
                        </section>

                        <section className="campaign-editor__panel">
                            <h3>Audience and delivery</h3>

                            <label className="campaign-editor__field">
                                <span>Audience</span>

                                <select
                                    value={form.audienceType}
                                    disabled={disabled}
                                    onChange={event =>
                                        changeAudience(
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value="all_eligible">
                                        All eligible subscribers
                                    </option>

                                    <option value="segment">
                                        Selected audience segment
                                    </option>
                                </select>
                            </label>

                            {form.audienceType === 'segment' && (
                                <label className="campaign-editor__field">
                                    <span>Active segment</span>

                                    <select
                                        required
                                        value={form.segmentId ?? ''}
                                        disabled={disabled}
                                        onChange={event =>
                                            update(
                                                'segmentId',
                                                event.target.value,
                                            )
                                        }
                                    >
                                        <option value="">
                                            Select segment
                                        </option>

                                        {form.segmentId
                                            && !segments.some(
                                                item =>
                                                    item.id ===
                                                    form.segmentId,
                                            )
                                            && (
                                                <option
                                                    value={form.segmentId}
                                                >
                                                    Existing segment
                                                </option>
                                            )}

                                        {segments
                                            .filter(item =>
                                                item.status === 'active',
                                            )
                                            .map(item => (
                                                <option
                                                    key={item.id}
                                                    value={item.id}
                                                >
                                                    {item.name}
                                                </option>
                                            ))}
                                    </select>
                                </label>
                            )}

                            <label className="campaign-editor__field">
                                <span>Delivery preference</span>

                                <select
                                    value={form.deliveryMode}
                                    disabled={disabled}
                                    onChange={event =>
                                        changeDeliveryMode(
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value="immediate">
                                        Immediate
                                    </option>

                                    <option value="scheduled">
                                        Scheduled
                                    </option>
                                </select>
                            </label>

                            {form.deliveryMode === 'scheduled' && (
                                <>
                                    <Field
                                        label="Preferred delivery date (UTC)"
                                        type="datetime-local"
                                        value={formatScheduleInput(
                                            form.scheduledAt,
                                        )}
                                        disabled={disabled}
                                        onChange={value =>
                                            update(
                                                'scheduledAt',
                                                parseScheduleInput(value),
                                            )
                                        }
                                    />

                                    <Field
                                        label="Scheduling timezone"
                                        value={form.scheduleTimezone}
                                        maximum={64}
                                        disabled={disabled}
                                        onChange={value =>
                                            update(
                                                'scheduleTimezone',
                                                value,
                                            )
                                        }
                                    />
                                </>
                            )}

                            <div className="campaign-editor__notice">
                                Saving these preferences does not
                                approve, schedule or send an email.
                                Only consent-eligible subscribers
                                may receive marketing campaigns.
                            </div>
                        </section>
                    </div>

                    <aside className="campaign-editor__preview">
                        <CampaignPreview
                            subject={form.subject}
                            previewText={form.previewText}
                            content={form.content}
                            design={form.design}
                            renderedText={previewText}
                        />

                        {form.content === null && (
                            <p>
                                Template content is inherited.
                                Save the draft and request a server
                                preview to inspect the rendered text.
                            </p>
                        )}

                        <button
                            type="button"
                            disabled={
                                disabled || !campaign || dirty
                            }
                            onClick={loadServerPreview}
                        >
                            Load saved server preview
                        </button>
                    </aside>
                </div>

                <footer className="campaign-editor__footer">
                    <span>
                        {dirty
                            ? 'Unsaved changes'
                            : 'Draft editor'}
                    </span>

                    <button
                        type="submit"
                        className="campaign-editor__primary"
                        disabled={disabled}
                    >
                        {disabled
                            ? 'Working...'
                            : 'Save campaign draft'}
                    </button>
                </footer>
            </form>
        </section>
    );
}