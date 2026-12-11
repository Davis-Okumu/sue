import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateDeliveryOverview,
    validateDeliveryList,
    validateDeliveryDetails,
    validateDeliveryCreate,
    validateDeliveryUpdate,
    validateDeliveryStatus,
} from './delivery.validation.js';

import {
    getOverviewController,
    listMethodsController,
    getMethodController,
    createMethodController,
    updateMethodController,
    updateMethodStatusController,
} from './delivery.controller.js';

const router = Router();

router.use((req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    next();
});

router.use(authenticateAdmin);

router.get(
    '/overview',
    validateDeliveryOverview,
    getOverviewController,
);

router.get(
    '/methods',
    validateDeliveryList,
    listMethodsController,
);

router.post(
    '/methods',
    validateDeliveryCreate,
    createMethodController,
);

router.get(
    '/methods/:id',
    validateDeliveryDetails,
    getMethodController,
);

router.patch(
    '/methods/:id',
    validateDeliveryUpdate,
    updateMethodController,
);

router.patch(
    '/methods/:id/status',
    validateDeliveryStatus,
    updateMethodStatusController,
);

export const adminDeliveryRouter = router;

export default adminDeliveryRouter;
