import {
    assertMarketingId,
    assertMarketingRevision,
} from '../marketing/marketing.utils.js';

export const CAMPAIGN_CONTENT_LIMITS = Object.freeze({
    maximumUrlLength: 2048,
    maximumTextLength: 10000,
    maximumBlocks: 100,
    maximumContentBytes: 262144,
});
export const DEFAULT_CAMPAIGN_DESIGN = Object.freeze({
    backgroundColor: '#f4f6f4',
    accentColor: '#315c45',
    textColor: '#24332b',
});

function text(value, maximum, required = false) {
    const result = String(value ?? '').trim();

    if (result.length > maximum) {
        throw new Error(
            `Text must not exceed ${maximum} characters.`,
        );
    }

    if (required && !result) {
        throw new Error('A required field is empty.');
    }

    return result;
}

function nullableText(value, maximum) {
    return text(value, maximum) || null;
}

function singleLine(value, maximum, required = false) {
    const result = text(value, maximum, required);

    if (/[\r\n]/u.test(result)) {
        throw new Error('Line breaks are not permitted.');
    }

    return result;
}

function nullableId(value) {
    return value ? assertMarketingId(value) : null;
}

function email(value) {
    const result = nullableText(value, 254);

    if (
        result
        && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(result)
    ) {
        throw new Error('Enter a valid email address.');
    }

    return result;
}

function httpsUrl(value) {
    const result = text(value, CAMPAIGN_CONTENT_LIMITS.maximumUrlLength, true);
    const parsed = new URL(result);

    if (
        parsed.protocol !== 'https:'
        || parsed.username
        || parsed.password
    ) {
        throw new Error(
            'Enter a valid HTTPS URL without credentials.',
        );
    }

    return result;
}

export function createContentBlock(type) {
    switch (type) {
        case 'heading':
            return { type, text: '', level: 2 };

        case 'paragraph':
            return { type, text: '' };

        case 'button':
            return { type, label: '', url: '' };

        case 'image':
            return { type, url: '', alt: '' };

        case 'divider':
            return { type };

        case 'spacer':
            return { type, height: 24 };

        default:
            throw new Error('Unsupported content block.');
    }
}

export function normalizeContentBlock(block) {
    switch (block.type) {
        case 'heading': {
            const level = Number(block.level);

            if (![1, 2, 3].includes(level)) {
                throw new Error('Invalid heading level.');
            }

            return {
                type: 'heading',
                text: text(block.text, CAMPAIGN_CONTENT_LIMITS.maximumTextLength, true),
                level,
            };
        }

        case 'paragraph':
            return {
                type: 'paragraph',
                text: text(block.text, CAMPAIGN_CONTENT_LIMITS.maximumTextLength, true),
            };

        case 'button':
            return {
                type: 'button',
                label: text(block.label, 150, true),
                url: httpsUrl(block.url),
            };

        case 'image':
            return {
                type: 'image',
                url: httpsUrl(block.url),
                alt: text(block.alt, 255, true),
            };

        case 'divider':
            return { type: 'divider' };

        case 'spacer': {
            const height = Number(block.height);

            if (
                !Number.isInteger(height)
                || height < 8
                || height > 80
            ) {
                throw new Error(
                    'Spacer height must be between 8 and 80.',
                );
            }

            return {
                type: 'spacer',
                height,
            };
        }

        default:
            throw new Error('Unsupported content block.');
    }
}

export function normalizeCampaignContent(content) {
    if (content === null) {
        return null;
    }

    if (!Array.isArray(content?.blocks)) {
        throw new Error('Invalid newsletter content.');
    }

    if (
        content.blocks.length >
        CAMPAIGN_CONTENT_LIMITS.maximumBlocks
    ) {
        throw new Error('Too many newsletter content blocks.');
    }

    const normalized = {
        schemaVersion: 1,
        blocks: content.blocks.map(normalizeContentBlock),
    };

    const size = new TextEncoder().encode(
        JSON.stringify(normalized),
    ).length;

    if (size > CAMPAIGN_CONTENT_LIMITS.maximumContentBytes) {
        throw new Error('Newsletter content is too large.');
    }

    return normalized;
}

export function normalizeCampaignDesign(design) {
    const result = {};

    for (const key of Object.keys(DEFAULT_CAMPAIGN_DESIGN)) {
        const value =
            design?.[key] ?? DEFAULT_CAMPAIGN_DESIGN[key];

        if (!/^#[0-9a-f]{6}$/iu.test(value)) {
            throw new Error('Invalid newsletter colour.');
        }

        result[key] = value;
    }

    return result;
}

export function createCampaignForm() {
    return {
        name: '',
        description: '',
        templateId: null,
        templateVersionId: null,
        subject: '',
        previewText: '',
        content: {
            schemaVersion: 1,
            blocks: [],
        },
        design: { ...DEFAULT_CAMPAIGN_DESIGN },
        senderName: '',
        senderEmail: '',
        replyToEmail: '',
        audienceType: 'all_eligible',
        segmentId: null,
        deliveryMode: 'immediate',
        scheduledAt: null,
        scheduleTimezone: null,
    };
}

export function buildCampaignPayload(form, revision) {
    const templateId = nullableId(form.templateId);
    const templateVersionId =
        nullableId(form.templateVersionId);

    if (Boolean(templateId) !== Boolean(templateVersionId)) {
        throw new Error(
            'Select both a template and its version.',
        );
    }

    if (
        !['all_eligible', 'segment'].includes(
            form.audienceType,
        )
    ) {
        throw new Error('Invalid audience type.');
    }

    const segmentId =
        form.audienceType === 'segment'
            ? nullableId(form.segmentId)
            : null;

    if (
        form.audienceType === 'segment'
        && !segmentId
    ) {
        throw new Error('Select an audience segment.');
    }

    if (
        !['immediate', 'scheduled'].includes(
            form.deliveryMode,
        )
    ) {
        throw new Error('Invalid delivery mode.');
    }

    let scheduledAt = null;
    let scheduleTimezone = null;

    if (form.deliveryMode === 'scheduled') {
        const date = new Date(form.scheduledAt);

        if (
            !form.scheduledAt
            || !Number.isFinite(date.getTime())
            || date.getTime() <= Date.now()
        ) {
            throw new Error(
                'Select a future scheduled date.',
            );
        }

        scheduleTimezone = text(
            form.scheduleTimezone,
            64,
            true,
        );

        new Intl.DateTimeFormat('en', {
            timeZone: scheduleTimezone,
        });

        scheduledAt = date.toISOString();
    }

    const payload = {
        name: text(form.name, 150, true),
        description: nullableText(form.description, 1000),
        templateId,
        templateVersionId,
        subject: singleLine(form.subject, 255),
        previewText: nullableText(form.previewText, 255),
        content: normalizeCampaignContent(form.content),
        design: normalizeCampaignDesign(form.design),
        senderName:
            singleLine(form.senderName, 150) || null,
        senderEmail: email(form.senderEmail),
        replyToEmail: email(form.replyToEmail),
        audienceType: form.audienceType,
        segmentId,
        deliveryMode: form.deliveryMode,
        scheduledAt,
        scheduleTimezone,
    };

    if (revision !== undefined) {
        if (revision > 4294967295) {
            throw new Error('Invalid record revision.');
        }

        payload.expectedRevision =
            assertMarketingRevision(revision);
    }

    return payload;
}

export function buildDuplicatePayload(name) {
    return {
        name: text(name, 150, true),
    };
}

export function buildCancellationPayload(revision, reason) {
    return {
        expectedRevision:
            assertMarketingRevision(revision),
        reason: text(reason, 1000, true),
    };
}