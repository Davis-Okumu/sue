import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    loginAdmin,
    logoutAdmin,
    getAdminProfile,
    updateAdminPassword,
} from './auth.service.js';

import {
    getAdminToken,
} from './session.service.js';

export const loginAdminController = asyncHandler(
    async (req, res) => {
        const result = await loginAdmin(
            req.adminInput,
        );

        res.setHeader('Cache-Control', 'no-store');

        return sendOk(res, result, {
            message: 'Administrator login successful.',
        });
    },
);

export const logoutAdminController = asyncHandler(
    async (req, res) => {
        const result = await logoutAdmin(
            getAdminToken(req),
        );

        return sendOk(res, result, {
            message: 'Administrator logged out.',
        });
    },
);

export const getAdminProfileController = asyncHandler(
    async (req, res) => {
        const admin = await getAdminProfile(
            req.admin.id,
        );

        return sendOk(res, { admin });
    },
);

export const changeAdminPasswordController = asyncHandler(
    async (req, res) => {
        const result = await updateAdminPassword({
            admin: req.admin,
            token: getAdminToken(req),
            ...req.adminInput,
        });

        return sendOk(res, result, {
            message: 'Password changed. Please sign in again.',
        });
    },
);
