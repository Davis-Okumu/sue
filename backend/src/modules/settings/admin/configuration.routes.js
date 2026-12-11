import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateConfigurationList,
    validateConfigurationSection,
    validateConfigurationUpdate,
    validateConfigurationHistory,
} from '../settings.schema.js';

import {
    getConfigurationController,
    getConfigurationSectionController,
    updateConfigurationSectionController,
    getConfigurationHistoryController,
} from './configuration.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.use((_req, res, next) => {
    res.setHeader(
        'Cache-Control',
        'private, no-store',
    );

    next();
});

router.get(
    '/',
    validateConfigurationList,
    getConfigurationController,
);

router.get(
    '/history',
    validateConfigurationHistory,
    getConfigurationHistoryController,
);

router.get(
    '/:section',
    validateConfigurationSection,
    getConfigurationSectionController,
);

router.patch(
    '/:section',
    validateConfigurationUpdate,
    updateConfigurationSectionController,
);

export const adminConfigurationRouter = router;

export default adminConfigurationRouter;
