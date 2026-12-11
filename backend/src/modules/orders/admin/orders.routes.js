import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    getOrdersOverviewController,
    listOrdersController,
    getOrderController,
    getOrderPaymentsController,
    getOrderInventoryController,
    updateOrderStatusController,
    cancelOrderController,
    fulfilOrderController,
} from './orders.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

router.get(
    '/overview',
    getOrdersOverviewController,
);

router.get(
    '/',
    listOrdersController,
);

router.get(
    '/:orderId/payments',
    getOrderPaymentsController,
);

router.get(
    '/:orderId/inventory',
    getOrderInventoryController,
);

router.get(
    '/:orderId',
    getOrderController,
);

router.patch(
    '/:orderId/status',
    updateOrderStatusController,
);

router.post(
    '/:orderId/cancel',
    cancelOrderController,
);

router.post(
    '/:orderId/fulfilment',
    fulfilOrderController,
);

export const adminOrdersRouter = router;

export default router;
