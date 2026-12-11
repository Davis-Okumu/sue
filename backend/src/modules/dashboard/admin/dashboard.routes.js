import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    getDashboardOverviewController,
    getDashboardSalesController,
    getDashboardRecentOrdersController,
    getDashboardTopBooksController,
    getDashboardAlertsController,
} from './dashboard.controller.js';

import {
    validateDashboardOverview,
    validateDashboardSales,
    validateDashboardRecentOrders,
    validateDashboardTopBooks,
    validateDashboardAlerts,
} from './dashboard.validation.js';

const router = Router();

// Defense in depth: authentication is enforced here
// even if this router is mounted independently.

router.use(authenticateAdmin);

router.use((_req, res, next) => {
    res.setHeader(
        'Cache-Control',
        'no-store, private',
    );

    return next();
});

router.get(
    '/overview',
    validateDashboardOverview,
    getDashboardOverviewController,
);

router.get(
    '/sales',
    validateDashboardSales,
    getDashboardSalesController,
);

router.get(
    '/recent-orders',
    validateDashboardRecentOrders,
    getDashboardRecentOrdersController,
);

router.get(
    '/top-books',
    validateDashboardTopBooks,
    getDashboardTopBooksController,
);

router.get(
    '/alerts',
    validateDashboardAlerts,
    getDashboardAlertsController,
);

export const adminDashboardRouter = router;

export default router;
