import {
    randomUUID,
} from 'node:crypto';

import {
    CONTENT_SCHEMA_VERSION,
    RENDERER_VERSION,
    ELIGIBILITY_POLICY_VERSION,
} from '../shared/newsletter.constants.js';

import {
    hashContent,
    parseStoredJson,
    isUnsignedId,
} from '../shared/newsletter.security.js';

import {
    renderNewsletter,
} from '../shared/newsletter.renderer.js';

import {
    getCampaignDeliveryConfiguration,
} from '../delivery/delivery.config.js';

import {
    lockSegment,
} from '../audiences/audiences.repository.js';

import {
    NEWSLETTER_CONSENT_POLICY,
} from '../newsletter.repository.js';

import {
    QUEUE_CODES,
    QUEUE_SCHEMA_VERSION,
} from './queue.constants.js';

import * as repository from './snapshots.repository.js';

function requireRevision(value) {
    if (
        !Number.isSafeInteger(value)
        || value < 1
        || value >= 4294967295
    ) {
        throw new Error(QUEUE_CODES.REVISION_CONFLICT);
    }

    return value;
}

export async function resolveSnapshotAudience(
    connection,
    campaign,
) {
    if (campaign.campaignType !== 'regular') {
        throw new Error(QUEUE_CODES.AUTOMATION_UNSUPPORTED);
    }

    const consentVersion = NEWSLETTER_CONSENT_POLICY.VERSION;

    if (
        typeof consentVersion !== 'string'
        || !consentVersion.trim()
    ) {
        throw new Error(QUEUE_CODES.INVALID_AUDIENCE);
    }

    let segment = null;

    if (campaign.audienceType === 'segment') {
        segment = await lockSegment(
            connection,
            campaign.segmentId,
        );

        if (
            !segment
            || segment.status !== 'active'
            || !['static', 'dynamic'].includes(
                segment.segmentType,
            )
        ) {
            throw new Error(QUEUE_CODES.INVALID_AUDIENCE);
        }
    } else if (
        campaign.audienceType !== 'all_eligible'
        || campaign.segmentId !== null
    ) {
        throw new Error(QUEUE_CODES.INVALID_AUDIENCE);
    }

    const definition = {
        schemaVersion: QUEUE_SCHEMA_VERSION,
        audienceType: campaign.audienceType,
        segmentId: segment?.id ?? null,
        segmentRevision: segment?.revision ?? null,
        segmentType: segment?.segmentType ?? null,
        rulesSchemaVersion: segment?.rulesSchemaVersion ?? null,
        rules: segment?.rules ?? null,
        consentVersion,
        eligibilityPolicyVersion: ELIGIBILITY_POLICY_VERSION,
    };

    return {
        segment,
        definition,
        hash: hashContent(definition),
    };
}

export async function buildSnapshotCandidate(
    connection,
    {
        campaignId,
        expectedRevision,
        adminId,
    },
) {
    if (
        !isUnsignedId(campaignId)
        || !isUnsignedId(adminId)
    ) {
        throw new Error(QUEUE_CODES.INVALID_CAMPAIGN);
    }

    requireRevision(expectedRevision);

    const campaign =
        await repository.lockCampaignForPreparation(
            connection,
            campaignId,
        );

    if (
        !campaign
        || campaign.status !== 'draft'
        || Number(campaign.revision) !== expectedRevision
    ) {
        throw new Error(QUEUE_CODES.REVISION_CONFLICT);
    }

    if (
        await repository.findCampaignSnapshot(
            connection,
            campaignId,
        )
    ) {
        throw new Error(QUEUE_CODES.INVALID_SNAPSHOT);
    }

    const configuration =
        getCampaignDeliveryConfiguration();

    if (
        !configuration.configured
        || campaign.senderName !== configuration.senderName
        || campaign.senderEmail !== configuration.senderEmail
        || (campaign.replyToEmail ?? null)
            !== configuration.replyToEmail
    ) {
        throw new Error('INVALID_CAMPAIGN_SENDER');
    }

    let template = null;

    if (campaign.templateId || campaign.templateVersionId) {
        if (
            !campaign.templateId
            || !campaign.templateVersionId
        ) {
            throw new Error('INVALID_TEMPLATE_REFERENCE');
        }

        template =
            await repository.findPublishedTemplateVersion(
                connection,
                campaign.templateId,
                campaign.templateVersionId,
            );

        if (!template) {
            throw new Error('PUBLISHED_TEMPLATE_REQUIRED');
        }
    }

    const content = parseStoredJson(
        campaign.content ?? template?.content,
    );

    const design = parseStoredJson(
        campaign.design ?? template?.design ?? null,
    );

    const subject = String(
        campaign.subject || template?.subject || '',
    ).trim();

    const previewText =
        campaign.previewText ?? template?.previewText ?? null;

    if (
        !subject
        || subject.length > 255
        || /[\r\n]/u.test(subject)
    ) {
        throw new Error('INVALID_CAMPAIGN_SUBJECT');
    }

    const rendered = renderNewsletter({
        subject,
        previewText,
        content,
        design,
    });

    if (
        typeof rendered.html !== 'string'
        || !rendered.html.trim()
        || typeof rendered.text !== 'string'
        || !rendered.text.trim()
    ) {
        throw new Error('INVALID_RENDERED_CAMPAIGN');
    }

    const audience = await resolveSnapshotAudience(
        connection,
        campaign,
    );

    const snapshot = {
        campaignId,
        campaignRevision: expectedRevision + 1,
        snapshotKey: randomUUID(),
        subject,
        previewText,
        content,
        design,
        html: rendered.html,
        text: rendered.text,
        contentSchemaVersion: CONTENT_SCHEMA_VERSION,
        rendererVersion: RENDERER_VERSION,

        contentHash: hashContent({
            subject,
            previewText,
            content,
            design,
            html: rendered.html,
            text: rendered.text,
            rendererVersion: RENDERER_VERSION,
        }),

        senderName: configuration.senderName,
        senderEmail: configuration.senderEmail,
        replyToEmail: configuration.replyToEmail,
        templateId: campaign.templateId,
        templateVersionId: campaign.templateVersionId,
        audienceType: campaign.audienceType,
        segmentId: audience.definition.segmentId,
        segmentRevision: audience.definition.segmentRevision,
        audienceDefinition: audience.definition,
        audienceSchemaVersion: QUEUE_SCHEMA_VERSION,
        audienceHash: audience.hash,
        eligibilityPolicyVersion: ELIGIBILITY_POLICY_VERSION,
        estimatedRecipientCount: null,
        adminId,
    };

    return {
        campaign,
        snapshot,
        segment: audience.segment,
    };
}

// This function prepares a candidate only.
// Approval, snapshot persistence and recipient persistence
// must share the same transaction in the lifecycle service.
