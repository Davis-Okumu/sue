import {
    Router,
} from 'express';

import {
    rateLimit,
} from 'express-rate-limit';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    loginAdminController,
    logoutAdminController,
    getAdminProfileController,
    changeAdminPasswordController,
} from './auth.controller.js';

import {
    validateAdminLogin,
    validateAdminChangePassword,
} from './auth.validation.js';

const router = Router();

function createAdminAuthLimiter(limit) {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,

        handler: (_req, _res, next) => {
            return next(
                new ApiError(
                    429,
                    'Too many authentication attempts. Try again later.',
                    {
                        code: 'ADMIN_RATE_LIMIT_EXCEEDED',
                    },
                ),
            );
        },
    });
}

const adminLoginLimiter =
    createAdminAuthLimiter(10);

const adminPasswordLimiter =
    createAdminAuthLimiter(5);

router.post(
    '/login',
    adminLoginLimiter,
    validateAdminLogin,
    loginAdminController,
);

router.post(
    '/logout',
    authenticateAdmin,
    logoutAdminController,
);

router.get(
    '/me',
    authenticateAdmin,
    getAdminProfileController,
);

router.patch(
    '/change-password',
    authenticateAdmin,
    adminPasswordLimiter,
    validateAdminChangePassword,
    changeAdminPasswordController,
);

export const adminAuthRouter = router;

export default router;
