import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    getPublicConfiguration,
} from '../settings.service.js';

export const getPublicConfigurationController =
    asyncHandler(async (_req, res) => {
        res.setHeader(
            'Cache-Control',
            'no-store',
        );

        const configuration =
            await getPublicConfiguration();

        return sendOk(
            res,
            configuration,
        );
    });
