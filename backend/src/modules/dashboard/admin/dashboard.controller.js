import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    getDashboardOverview,
    getDashboardSales,
    getDashboardRecentOrders,
    getDashboardTopBooks,
    getDashboardAlerts,
} from './dashboard.service.js';

export const getDashboardOverviewController =
    asyncHandler(async (req, res) => {
        const result = await getDashboardOverview(
            req.dashboardQuery,
        );

        return sendOk(res, result);
    });

export const getDashboardSalesController =
    asyncHandler(async (req, res) => {
        const result = await getDashboardSales(
            req.dashboardQuery,
        );

        return sendOk(res, result);
    });

export const getDashboardRecentOrdersController =
    asyncHandler(async (req, res) => {
        const result = await getDashboardRecentOrders(
            req.dashboardQuery,
        );

        return sendOk(res, result);
    });

export const getDashboardTopBooksController =
    asyncHandler(async (req, res) => {
        const result = await getDashboardTopBooks(
            req.dashboardQuery,
        );

        return sendOk(res, result);
    });

export const getDashboardAlertsController =
    asyncHandler(async (req, res) => {
        const result = await getDashboardAlerts(
            req.dashboardQuery,
        );

        return sendOk(res, result);
    });
