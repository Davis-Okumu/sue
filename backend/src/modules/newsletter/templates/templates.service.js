import {
    withTransaction,
} from '../../../config/database.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    renderNewsletter,
} from '../shared/newsletter.renderer.js';

import {
    isUnsignedId,
} from '../shared/newsletter.security.js';

import * as repository from './templates.repository.js';

function conflict(message) {
    return new ApiError(409, message);
}

function requireAdmin(adminId) {
    if (!isUnsignedId(adminId)) {
        throw new ApiError(401, 'Administrator authentication required.');
    }

    return String(adminId);
}

async function requireLockedTemplate(
    connection,
    id,
    expectedRevision,
) {
    const template = await repository.lockTemplate(
        connection,
        id,
    );

    if (!template) {
        throw new ApiError(404, 'Newsletter template not found.');
    }

    if (template.revision !== expectedRevision) {
        throw conflict('The template has changed. Refresh and retry.');
    }

    if (template.status === 'archived') {
        throw conflict('Archived templates cannot be modified.');
    }

    return template;
}

async function requireDraft(connection, id, expectedRevision) {
    const draft = await repository.lockDraft(connection, id);

    if (!draft) {
        throw conflict('No editable draft exists.');
    }

    if (draft.revision !== expectedRevision) {
        throw conflict('The draft has changed. Refresh and retry.');
    }

    return draft;
}

export const listTemplates = repository.listTemplates;

export async function getTemplate(id) {
    const template = await repository.findTemplate(id);

    if (!template) {
        throw new ApiError(404, 'Newsletter template not found.');
    }

    const versions = await repository.findVersions(id);

    return {
        ...template,
        draft: versions.find(
            (version) => version.status === 'draft',
        ) ?? null,
        publishedVersion: versions.find(
            (version) => version.status === 'published',
        ) ?? null,
        versions,
    };
}

export async function createTemplate(input, actor) {
    const adminId = requireAdmin(actor);

    const id = await withTransaction(async (connection) => {
        const templateId = await repository.insertTemplate(
            connection,
            input,
            adminId,
        );

        await repository.insertDraft(
            connection,
            templateId,
            1,
            input.draft,
            adminId,
        );

        return templateId;
    });

    return getTemplate(id);
}

export async function updateTemplate(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        const current = await requireLockedTemplate(
            connection,
            id,
            input.expectedRevision,
        );

        await repository.updateMetadata(
            connection,
            id,
            {
                name: input.name ?? current.name,
                slug: input.slug ?? current.slug,
                description: input.description === undefined
                    ? current.description
                    : input.description,
                category: input.category ?? current.category,
            },
            adminId,
        );
    });

    return getTemplate(id);
}

export async function createDraft(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        await requireLockedTemplate(
            connection,
            id,
            input.expectedRevision,
        );

        if (await repository.lockDraft(connection, id)) {
            throw conflict('An editable draft already exists.');
        }

        const published = await repository.findPublishedVersion(
            connection,
            id,
        );

        if (!published) {
            throw conflict('No published version is available.');
        }

        const versionNumber = await repository.nextVersionNumber(
            connection,
            id,
        );

        await repository.insertDraft(
            connection,
            id,
            versionNumber,
            {
                subject: published.subject,
                previewText: published.previewText,
                content: published.content,
                design: published.design,
                changeSummary: null,
            },
            adminId,
        );

        await repository.incrementTemplateRevision(
            connection,
            id,
            adminId,
        );
    });

    return getTemplate(id);
}

export async function updateDraft(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        await requireLockedTemplate(
            connection,
            id,
            input.expectedRevision,
        );

        const draft = await requireDraft(
            connection,
            id,
            input.expectedDraftRevision,
        );

        await repository.updateDraft(
            connection,
            draft.id,
            input,
            adminId,
        );

        await repository.incrementTemplateRevision(
            connection,
            id,
            adminId,
        );
    });

    return getTemplate(id);
}

export async function previewTemplate(id) {
    const template = await getTemplate(id);

    const version = template.draft ?? template.publishedVersion;

    if (!version) {
        throw conflict('No template content is available.');
    }

    return renderNewsletter(version);
}

export async function publishTemplate(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        await requireLockedTemplate(
            connection,
            id,
            input.expectedRevision,
        );

        const draft = await requireDraft(
            connection,
            id,
            input.expectedDraftRevision,
        );

        if (!draft.subject.trim()) {
            throw conflict('A subject is required before publication.');
        }

        if (!draft.content.blocks.some(
            (block) => [
                'heading',
                'paragraph',
                'button',
                'image',
            ].includes(block.type),
        )) {
            throw conflict('Newsletter content is required.');
        }

        const rendered = renderNewsletter(draft);

        await repository.publishDraft(
            connection,
            id,
            draft.id,
            rendered,
            adminId,
        );
    });

    return getTemplate(id);
}

export async function duplicateTemplate(id, input, actor) {
    const source = await getTemplate(id);
    const version = source.draft ?? source.publishedVersion;

    if (!version) {
        throw conflict('No template content is available.');
    }

    return createTemplate({
        name: input.name,
        slug: input.slug,
        description: source.description,
        category: source.category,
        draft: {
            subject: version.subject,
            previewText: version.previewText,
            content: version.content,
            design: version.design,
            changeSummary: 'Duplicated from an existing template.',
        },
    }, actor);
}

export async function archiveTemplate(id, input, actor) {
    const adminId = requireAdmin(actor);

    await withTransaction(async (connection) => {
        await requireLockedTemplate(
            connection,
            id,
            input.expectedRevision,
        );

        await repository.archiveTemplate(
            connection,
            id,
            adminId,
        );
    });

    return getTemplate(id);
}

export async function deleteTemplate(id, input, actor) {
    requireAdmin(actor);

    return withTransaction(async (connection) => {
        const template = await requireLockedTemplate(
            connection,
            id,
            input.expectedRevision,
        );

        if (template.status !== 'draft') {
            throw conflict('Only unpublished templates may be deleted.');
        }

        const deleted = await repository.deleteUnpublishedTemplate(
            connection,
            id,
        );

        if (!deleted) {
            throw conflict('Template history or campaign references exist.');
        }

        return {
            id,
            deleted: true,
        };
    });
}
