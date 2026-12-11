import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import { asyncHandler } from '../../../utils/async-handler.js';

import {
    getDeliveryOverview,
    getDeliveryMethods,
    getDeliveryMethod,
    createDeliveryMethod,
    updateDeliveryMethod,
    updateDeliveryMethodStatus,
} from './delivery.service.js';

export const getOverviewController = asyncHandler(
    async (req, res) => {
        return sendOk(res, await getDeliveryOverview());
    },
);

export const listMethodsController = asyncHandler(
    async (req, res) => {
        return sendOk(res, await getDeliveryMethods());
    },
);

export const getMethodController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getDeliveryMethod(
                req.adminDeliveryInput.params.id,
            ),
        );
    },
);

export const createMethodController = asyncHandler(
    async (req, res) => {
        return sendCreated(
            res,
            await createDeliveryMethod(
                req.adminDeliveryInput.body,
            ),
        );
    },
);

export const updateMethodController = asyncHandler(
    async (req, res) => {
        const { params, body } = req.adminDeliveryInput;

        return sendOk(
            res,
            await updateDeliveryMethod(params.id, body),
        );
    },
);

export const updateMethodStatusController = asyncHandler(
    async (req, res) => {
        const { params, body } = req.adminDeliveryInput;

        return sendOk(
            res,
            await updateDeliveryMethodStatus(
                params.id,
                body.isActive,
            ),
        );
    },
);
