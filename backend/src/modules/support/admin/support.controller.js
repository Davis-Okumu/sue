import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import * as service from './support.service.js';

function input(req) {
    return req.adminSupportInput;
}

function id(req) {
    return input(req).params.id;
}

export const getSupportOverviewController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.getSupportOverview(),
        );
    },
);

export function listSupportController(resource) {
    return asyncHandler(async (req, res) => {
        return sendOk(
            res,
            await service.listSupportRecords(
                resource,
                input(req).query,
            ),
        );
    });
}

export function getSupportController(resource) {
    return asyncHandler(async (req, res) => {
        return sendOk(
            res,
            await service.getSupportRecord(
                resource,
                id(req),
            ),
        );
    });
}

export function createSupportController(resource) {
    return asyncHandler(async (req, res) => {
        return sendCreated(
            res,
            await service.createSupportRecord(
                resource,
                input(req).body,
            ),
        );
    });
}

export function updateSupportController(resource) {
    return asyncHandler(async (req, res) => {
        return sendOk(
            res,
            await service.updateSupportRecord(
                resource,
                id(req),
                input(req).body,
            ),
        );
    });
}

export function deleteSupportController(resource) {
    return asyncHandler(async (req, res) => {
        return sendOk(
            res,
            await service.removeSupportRecord(
                resource,
                id(req),
            ),
        );
    });
}

export const updateMessageStatusController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.changeMessageStatus(
                id(req),
                input(req).body,
            ),
        );
    },
);

export const updateArticleStatusController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.changeArticleStatus(
                id(req),
                input(req).body,
            ),
        );
    },
);
