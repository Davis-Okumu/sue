import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    getConfiguration,
    getConfigurationSection,
    saveConfigurationSection,
    getConfigurationHistory,
} from '../settings.service.js';

export const getConfigurationController = asyncHandler(
    async (_req, res) => {
        return sendOk(
            res,
            await getConfiguration(),
        );
    },
);

export const getConfigurationSectionController =
    asyncHandler(async (_req, res) => {
        const { section } = res.locals.settingsInput;

        return sendOk(
            res,
            await getConfigurationSection(section),
        );
    });

export const updateConfigurationSectionController =
    asyncHandler(async (req, res) => {
        const input = res.locals.settingsInput;

        return sendOk(
            res,
            await saveConfigurationSection({
                ...input,
                adminId: req.admin?.id,
            }),
        );
    });

export const getConfigurationHistoryController =
    asyncHandler(async (_req, res) => {
        return sendOk(
            res,
            await getConfigurationHistory(
                res.locals.settingsInput,
            ),
        );
    });
