import { sendOk } from '../../../utils/api-response.js';
import { asyncHandler } from '../../../utils/async-handler.js';

import {
    getContentPages,
    getContentPage,
    updateContentPage,
    rejectContentPublicationChange,
} from './content.service.js';

export const listPagesController = asyncHandler(
    async (req, res) => {
        return sendOk(res, await getContentPages());
    },
);

export const getPageController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getContentPage(
                req.adminContentInput.params.pageKey,
            ),
        );
    },
);

export const updatePageController = asyncHandler(
    async (req, res) => {
        const { params, body } = req.adminContentInput;

        return sendOk(
            res,
            await updateContentPage(params.pageKey, body),
        );
    },
);

export const updatePageStatusController = asyncHandler(
    async () => rejectContentPublicationChange(),
);
