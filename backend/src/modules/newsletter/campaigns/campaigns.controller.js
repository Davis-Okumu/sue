import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import { z } from 'zod';

import * as service from './campaigns.service.js';
import * as validation from './campaigns.validation.js';

function parse(schema, value) {
    const result = schema.safeParse(value);

    if (!result.success) {
        throw new ApiError(
            400,
            'Invalid campaign request.',
            {
                details: result.error.issues.map((issue) => ({
                    path: issue.path.join('.'),
                    message: issue.message,
                })),
            },
        );
    }

    return result.data;
}

function id(req) {
    return parse(
        validation.campaignIdSchema,
        req.params.id,
    );
}

function actor(req) {
    return req.admin?.id;
}

const paginationSchema = z.object({
    page: z.coerce.number()
        .int()
        .min(1)
        .max(10000)
        .default(1),

    limit: z.coerce.number()
        .int()
        .min(1)
        .max(100)
        .default(25),
}).strict();

export const listCampaignsController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.listCampaigns(
            parse(validation.listCampaignsSchema, req.query),
        ),
    ),
);

export const getCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getCampaign(id(req)),
    ),
);

export const createCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.createCampaign(
            parse(validation.createCampaignSchema, req.body),
            actor(req),
        ),
    ),
);

export const updateCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.updateCampaign(
            id(req),
            parse(validation.updateCampaignSchema, req.body),
            actor(req),
        ),
    ),
);

export const duplicateCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.duplicateCampaign(
            id(req),
            parse(validation.duplicateCampaignSchema, req.body),
            actor(req),
        ),
    ),
);

export const previewCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.previewCampaign(id(req)),
    ),
);

export const cancelCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.cancelCampaign(
            id(req),
            parse(validation.cancelCampaignSchema, req.body),
            actor(req),
        ),
    ),
);

export const deleteCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.deleteCampaign(
            id(req),
            actor(req),
        ),
    ),
);

export const approveCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.approveCampaign(
            id(req),
            parse(validation.campaignLifecycleSchema, req.body),
            actor(req),
        ),
    ),
);

export const scheduleCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.scheduleCampaign(
            id(req),
            parse(validation.campaignLifecycleSchema, req.body),
            actor(req),
        ),
    ),
);

export const sendCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.sendCampaign(
            id(req),
            parse(validation.campaignLifecycleSchema, req.body),
            actor(req),
        ),
    ),
);

export const testCampaignController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.sendTestEmail(
            id(req),
            parse(validation.testEmailSchema, req.body),
            actor(req),
        ),
    ),
);

export const listCampaignRecipientsController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.listCampaignRecipients(
            id(req),
            parse(paginationSchema, req.query),
        ),
    ),
);

export const getCampaignAnalyticsController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getCampaignAnalytics(id(req)),
    ),
);
