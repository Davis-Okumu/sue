import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import * as service from './templates.service.js';
import * as validation from './templates.validation.js';

function id(req) {
    return validation.templateIdSchema.parse(req.params.id);
}

function actor(req) {
    return req.admin?.id;
}

export const listTemplatesController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.listTemplates(
            validation.listTemplatesSchema.parse(req.query),
        ),
    ),
);

export const getTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getTemplate(id(req)),
    ),
);

export const createTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.createTemplate(
            validation.createTemplateSchema.parse(req.body),
            actor(req),
        ),
    ),
);

export const updateTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.updateTemplate(
            id(req),
            validation.updateTemplateSchema.parse(req.body),
            actor(req),
        ),
    ),
);

export const createDraftController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.createDraft(
            id(req),
            validation.lifecycleSchema.parse(req.body),
            actor(req),
        ),
    ),
);

export const updateDraftController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.updateDraft(
            id(req),
            validation.updateDraftSchema.parse(req.body),
            actor(req),
        ),
    ),
);

export const previewTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.previewTemplate(id(req)),
    ),
);

export const publishTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.publishTemplate(
            id(req),
            validation.publishTemplateSchema.parse(req.body),
            actor(req),
        ),
    ),
);

export const duplicateTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.duplicateTemplate(
            id(req),
            validation.duplicateTemplateSchema.parse(req.body),
            actor(req),
        ),
    ),
);

export const archiveTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.archiveTemplate(
            id(req),
            validation.lifecycleSchema.parse(req.body),
            actor(req),
        ),
    ),
);

export const deleteTemplateController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.deleteTemplate(
            id(req),
            validation.lifecycleSchema.parse(req.body),
            actor(req),
        ),
    ),
);
