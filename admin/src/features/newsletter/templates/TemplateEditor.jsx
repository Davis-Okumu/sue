import { useState } from 'react';

import CampaignContentBuilder
    from '../campaigns/CampaignContentBuilder.jsx';

import TemplatePreview from './TemplatePreview.jsx';
import TemplateVersions from './TemplateVersions.jsx';

import {
    TEMPLATE_CATEGORIES,
} from '../marketing/marketing.constants.js';

import {
    marketingTemplatesApi as api,
} from '../marketing/marketing.api.js';

import {
    useCampaignMutation,
} from '../campaigns/useCampaigns.js';

import {
    createSlug,
    normalizeSlug,
    requiredText,
    revisionPayload,
} from '../marketing/marketing.forms.js';

import {
    createTemplateForm,
    createDraftForm,
    buildTemplateCreate,
    buildTemplateMetadata,
    buildDraftUpdate,
    buildPublication,
} from './templates.validation.js';

import './TemplateEditor.css';

export default function TemplateEditor({
    record = null,
    canManage = false,
    onSaved,
    onClose,
}) {
    const [metadata, setMetadata] = useState(
        () => createTemplateForm(record),
    );

    const [draft, setDraft] = useState(
        () => createDraftForm(record?.draft),
    );

    const [selectedVersion, setSelectedVersion] = useState(null);
    const [duplicateName, setDuplicateName] = useState('');
    const [duplicateSlug, setDuplicateSlug] = useState('');
    const [confirmation, setConfirmation] = useState('');

    const mutation = useCampaignMutation();

    const archived = record?.status === 'archived';
    const editable = canManage && !archived && !mutation.busy;
    const draftEditable = editable && (!record || Boolean(record.draft));

    function updateMetadata(key, value) {
        setMetadata(previous => ({
            ...previous,
            [key]: value,
        }));
    }

    function updateDraft(key, value) {
        setDraft(previous => ({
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
        <section className="marketing-workspace template-editor">
            <div className="marketing-workspace__actions">
                <button
                    type="button"
                    disabled={mutation.busy}
                    onClick={onClose}
                >
                    Back to templates
                </button>

                <strong>
                    {record ? record.name : 'Create template'}
                </strong>
            </div>

            {mutation.error && (
                <p role="alert">{mutation.error}</p>
            )}

            <section className="marketing-workspace__panel">
                <h2>Template information</h2>

                <fieldset disabled={!editable}>
                    <label>
                        Name
                        <input
                            maxLength={150}
                            value={metadata.name}
                            onChange={event =>
                                updateMetadata('name', event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Slug
                        <input
                            maxLength={160}
                            value={metadata.slug}
                            onChange={event =>
                                updateMetadata('slug', event.target.value)
                            }
                        />
                    </label>

                    <button
                        type="button"
                        onClick={() =>
                            updateMetadata('slug', createSlug(metadata.name))
                        }
                    >
                        Generate slug
                    </button>

                    <label>
                        Category
                        <select
                            value={metadata.category}
                            onChange={event =>
                                updateMetadata('category', event.target.value)
                            }
                        >
                            {TEMPLATE_CATEGORIES.map(category => (
                                <option key={category} value={category}>
                                    {category.replaceAll('_', ' ')}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        Description
                        <textarea
                            maxLength={1000}
                            value={metadata.description}
                            onChange={event =>
                                updateMetadata('description', event.target.value)
                            }
                        />
                    </label>

                    {record && (
                        <button
                            type="button"
                            onClick={() => run(() => api.update(record.id, {
                                ...buildTemplateMetadata(metadata),
                                ...revisionPayload(record.revision),
                            }))}
                        >
                            Save information
                        </button>
                    )}
                </fieldset>
            </section>

            {(!record || record.draft) && (
                <div className="marketing-workspace__grid">
                    <section className="marketing-workspace__panel">
                        <h2>Editable draft</h2>

                        <label>
                            Subject
                            <input
                                disabled={!draftEditable}
                                maxLength={255}
                                value={draft.subject}
                                onChange={event =>
                                    updateDraft('subject', event.target.value)
                                }
                            />
                        </label>

                        <label>
                            Preview text
                            <input
                                disabled={!draftEditable}
                                maxLength={255}
                                value={draft.previewText}
                                onChange={event =>
                                    updateDraft('previewText', event.target.value)
                                }
                            />
                        </label>

                        <CampaignContentBuilder
                            content={draft.content}
                            design={draft.design}
                            disabled={!draftEditable}
                            onContentChange={value =>
                                updateDraft('content', value)
                            }
                            onDesignChange={value =>
                                updateDraft('design', value)
                            }
                        />

                        <label>
                            Change summary
                            <textarea
                                disabled={!draftEditable}
                                maxLength={1000}
                                value={draft.changeSummary}
                                onChange={event =>
                                    updateDraft('changeSummary', event.target.value)
                                }
                            />
                        </label>

                        <button
                            type="button"
                            data-primary="true"
                            disabled={!draftEditable}
                            onClick={() => run(() =>
                                record
                                    ? api.updateDraft(
                                        record.id,
                                        buildDraftUpdate(draft, record),
                                    )
                                    : api.create(
                                        buildTemplateCreate(metadata, draft),
                                    )
                            )}
                        >
                            {record ? 'Save draft' : 'Create template'}
                        </button>
                    </section>

                    <section className="marketing-workspace__panel">
                        <TemplatePreview version={draft} />
                    </section>
                </div>
            )}

            {record && (
                <>
                    <section className="marketing-workspace__panel">
                        <TemplateVersions
                            versions={record.versions ?? []}
                            onSelect={setSelectedVersion}
                        />

                        <TemplatePreview
                            version={
                                selectedVersion
                                ?? record.publishedVersion
                                ?? record.draft
                            }
                        />
                    </section>

                    {editable && (
                        <section className="marketing-workspace__panel">
                            <h3>Template lifecycle</h3>

                            {!record.draft && record.publishedVersion && (
                                <button
                                    type="button"
                                    onClick={() => run(() =>
                                        api.createDraft(
                                            record.id,
                                            revisionPayload(record.revision),
                                        )
                                    )}
                                >
                                    Create new draft version
                                </button>
                            )}

                            <label>
                                Type PUBLISH or ARCHIVE to confirm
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
                                        !record.draft
                                        || confirmation !== 'PUBLISH'
                                    }
                                    onClick={() => run(() =>
                                        api.publish(
                                            record.id,
                                            buildPublication(record),
                                        )
                                    )}
                                >
                                    Publish saved draft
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
                                    Archive template
                                </button>
                            </div>

                            <p>
                                Publication makes a saved template version
                                reusable. It does not send an email.
                            </p>
                        </section>
                    )}

                    {canManage && (
                        <section className="marketing-workspace__panel">
                            <h3>Duplicate template</h3>

                            <label>
                                New name
                                <input
                                    maxLength={150}
                                    value={duplicateName}
                                    onChange={event => {
                                        setDuplicateName(event.target.value);
                                        setDuplicateSlug(
                                            createSlug(event.target.value),
                                        );
                                    }}
                                />
                            </label>

                            <label>
                                New slug
                                <input
                                    maxLength={160}
                                    value={duplicateSlug}
                                    onChange={event =>
                                        setDuplicateSlug(event.target.value)
                                    }
                                />
                            </label>

                            <button
                                type="button"
                                disabled={mutation.busy}
                                onClick={() => run(() =>
                                    api.duplicate(record.id, {
                                        name: requiredText(
                                            duplicateName, 150, 'Name',
                                        ),
                                        slug: normalizeSlug(duplicateSlug),
                                    })
                                )}
                            >
                                Duplicate
                            </button>
                        </section>
                    )}
                </>
            )}
        </section>
    );
}