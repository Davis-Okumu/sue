import {
    Router,
} from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    getCustomersOverviewController,
    listCustomersController,
    getCustomerController,
    getCustomerOrdersController,
    getCustomerPaymentsController,
    getCustomerRegistrationsController,
    updateCustomerStatusController,
} from './customers.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.use((req, res, next) => {
    res.set(
        'Cache-Control',
        'private, no-store',
    );

    next();
});

router.get(
    '/overview',
    getCustomersOverviewController,
);

router.get(
    '/',
    listCustomersController,
);

router.get(
    '/:customerId',
    getCustomerController,
);

router.get(
    '/:customerId/orders',
    getCustomerOrdersController,
);

router.get(
    '/:customerId/payments',
    getCustomerPaymentsController,
);

router.get(
    '/:customerId/registrations',
    getCustomerRegistrationsController,
);

router.patch(
    '/:customerId/status',
    updateCustomerStatusController,
);

export const adminCustomersRouter = router;

export default router;
