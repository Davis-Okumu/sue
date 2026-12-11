import adminConfigurationRouter from './configuration.routes.js';

import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateSettingsOverview,
} from './settings.validation.js';

import {
    getSettingsOverviewController,
} from './settings.controller.js';

const router = Router();

router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
});

router.use(authenticateAdmin);

router.get(
    '/overview',
    validateSettingsOverview,
    getSettingsOverviewController,
);

router.use('/configuration', adminConfigurationRouter);

export const adminSettingsRouter = router;

export default adminSettingsRouter;
