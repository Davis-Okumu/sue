import {
    TEMPLATE_CATEGORIES,
} from '../marketing/marketing.constants.js';

import {
    metadataPayload,
    optionalText,
    revisionPayload,
} from '../marketing/marketing.forms.js';

import {
    DEFAULT_CAMPAIGN_DESIGN,
    normalizeCampaignContent,
    normalizeCampaignDesign,
} from '../campaigns/campaigns.validation.js';

export function createTemplateForm(record = null) {
    return {
        name: record?.name ?? '',
        slug: record?.slug ?? '',
        description: record?.description ?? '',
        category: record?.category ?? 'general',
    };
}

export function createDraftForm(version = null) {
    return {
        subject: version?.subject ?? '',
        previewText: version?.previewText ?? '',
        content: version?.content ?? {
            schemaVersion: 1,
            blocks: [],
        },
        design: version?.design ?? {
            ...DEFAULT_CAMPAIGN_DESIGN,
        },
        changeSummary: version?.changeSummary ?? '',
    };
}

export function buildTemplateMetadata(form) {
    if (!TEMPLATE_CATEGORIES.includes(form.category)) {
        throw new Error('Invalid template category.');
    }

    return {
        ...metadataPayload(form),
        category: form.category,
    };
}

export function buildTemplateDraft(form) {
    const subject = String(form.subject ?? '').trim();

    if (subject.length > 255 || /[\r\n]/u.test(subject)) {
        throw new Error('Invalid newsletter subject.');
    }

    const content = normalizeCampaignContent(form.content);

    if (!content) {
        throw new Error('Template content is required.');
    }

    return {
        subject,
        previewText: optionalText(
            form.previewText, 255, 'Preview text',
        ),
        content,
        design: normalizeCampaignDesign(form.design),
        changeSummary: optionalText(
            form.changeSummary, 1000, 'Change summary',
        ),
    };
}

export function buildTemplateCreate(metadata, draft) {
    return {
        ...buildTemplateMetadata(metadata),
        draft: buildTemplateDraft(draft),
    };
}

export function buildDraftUpdate(form, record) {
    if (!record.draft) {
        throw new Error('No editable draft exists.');
    }

    return {
        ...buildTemplateDraft(form),
        ...revisionPayload(record.revision),
        expectedDraftRevision:
            revisionPayload(record.draft.revision).expectedRevision,
    };
}

export function buildPublication(record) {
    const draft = record.draft;

    if (!draft?.subject?.trim()) {
        throw new Error('Save a subject before publication.');
    }

    if (!draft.content?.blocks?.some(block =>
        ['heading', 'paragraph', 'button', 'image']
            .includes(block.type)
    )) {
        throw new Error('Save newsletter content before publication.');
    }

    return {
        ...revisionPayload(record.revision),
        expectedDraftRevision:
            revisionPayload(draft.revision).expectedRevision,
    };
}