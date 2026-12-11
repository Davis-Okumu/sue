import {
    sendOk,
    sendCreated,
} from '../../utils/api-response.js';

import {
    asyncHandler,
} from '../../utils/async-handler.js';

import {
    accountIdSchema,
    accountPaginationSchema,
    administratorListSchema,
    profileUpdateSchema,
    currentPasswordSchema,
    administratorCreateSchema,
    administratorStatusSchema,
    parseAccountInput,
} from './account.validation.js';

import * as service from './account.service.js';

export const overviewController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getAccountOverview(req.admin),
    ),
);

export const updateProfileController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.updateAccountProfile(
            req.admin,
            parseAccountInput(profileUpdateSchema, req.body),
        ),
    ),
);

export const sessionsController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getAccountSessions(
            req.admin,
            parseAccountInput(accountPaginationSchema, req.query),
        ),
    ),
);

export const revokeSessionController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.revokeAccountSession(
            req.admin,
            parseAccountInput(accountIdSchema, req.params.id),
            parseAccountInput(currentPasswordSchema, req.body),
        ),
    ),
);

export const revokeOthersController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.revokeOtherAccountSessions(
            req.admin,
            parseAccountInput(currentPasswordSchema, req.body),
        ),
    ),
);

export const activityController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getAccountActivity(
            req.admin,
            parseAccountInput(accountPaginationSchema, req.query),
        ),
    ),
);

export const administratorsController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getAdministrators(
            parseAccountInput(administratorListSchema, req.query),
        ),
    ),
);

export const administratorController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.getAdministrator(
            parseAccountInput(accountIdSchema, req.params.id),
        ),
    ),
);

export const createAdministratorController = asyncHandler(
    async (req, res) => sendCreated(
        res,
        await service.createAdministrator(
            req.admin,
            parseAccountInput(administratorCreateSchema, req.body),
        ),
    ),
);

export const administratorStatusController = asyncHandler(
    async (req, res) => sendOk(
        res,
        await service.changeAdministratorStatus(
            req.admin,
            parseAccountInput(accountIdSchema, req.params.id),
            parseAccountInput(administratorStatusSchema, req.body),
        ),
    ),
);
