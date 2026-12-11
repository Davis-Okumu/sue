import { sendOk } from '../../../utils/api-response.js';
import { asyncHandler } from '../../../utils/async-handler.js';

import {
    getSettingsOverview,
} from './settings.service.js';

export const getSettingsOverviewController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getSettingsOverview(),
        );
    },
);
