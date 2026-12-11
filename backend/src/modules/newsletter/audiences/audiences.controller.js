import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import * as service from './audiences.service.js';
import * as validation from './audiences.validation.js';

function parse(schema, value) {
    const result = schema.safeParse(value);

    if (!result.success) {
        throw new ApiError(
            400,
            'Invalid newsletter audience request.',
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
        validation.audienceIdSchema,
        req.params.id,
    );
}

function actor(req) {
    return req.admin?.id;
}

export const listSegmentsController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.listSegments(
            parse(validation.listSegmentsSchema, req.query),
        ),
    ),
);

export const getSegmentController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getSegment(id(req)),
    ),
);

export const createSegmentController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.createSegment(
            parse(validation.createSegmentSchema, req.body),
            actor(req),
        ),
    ),
);

export const updateSegmentController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.updateSegment(
            id(req),
            parse(validation.updateSegmentSchema, req.body),
            actor(req),
        ),
    ),
);

export const activateSegmentController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.activateSegment(
            id(req),
            parse(validation.lifecycleSchema, req.body),
            actor(req),
        ),
    ),
);

export const archiveSegmentController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.archiveSegment(
            id(req),
            parse(validation.lifecycleSchema, req.body),
            actor(req),
        ),
    ),
);

export const deleteSegmentController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.deleteSegment(
            id(req),
            parse(validation.lifecycleSchema, req.body),
            actor(req),
        ),
    ),
);

export const listMembersController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.listMembers(
            id(req),
            parse(validation.paginationSchema, req.query),
        ),
    ),
);

export const addMembersController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.addMembers(
            id(req),
            parse(validation.membershipSchema, req.body),
            actor(req),
        ),
    ),
);

export const removeMembersController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.removeMembers(
            id(req),
            parse(validation.membershipSchema, req.body),
            actor(req),
        ),
    ),
);

export const previewAudienceController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.previewAudience(
            parse(validation.previewAudienceSchema, req.body),
        ),
    ),
);
