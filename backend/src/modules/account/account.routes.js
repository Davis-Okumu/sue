import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../middleware/authenticate-admin.js';

import {
    authRateLimiter,
} from '../../middleware/rate-limit.js';

import {
    overviewController,
    updateProfileController,
    sessionsController,
    revokeSessionController,
    revokeOthersController,
    activityController,
    administratorsController,
    administratorController,
    createAdministratorController,
    administratorStatusController,
} from './account.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    return next();
});

router.get('/overview', overviewController);

router.patch('/profile', updateProfileController);

router.get('/sessions', sessionsController);

router.post(
    '/sessions/revoke-others',
    authRateLimiter,
    revokeOthersController,
);

router.post(
    '/sessions/:id/revoke',
    authRateLimiter,
    revokeSessionController,
);

router.get('/activity', activityController);

router.get('/administrators', administratorsController);

router.post(
    '/administrators',
    authRateLimiter,
    createAdministratorController,
);

router.get(
    '/administrators/:id',
    administratorController,
);

router.patch(
    '/administrators/:id/status',
    authRateLimiter,
    administratorStatusController,
);

export const adminAccountRouter = router;

export default adminAccountRouter;
