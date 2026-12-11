import { z } from 'zod';

import {
    ApiError,
} from '../../../utils/api-error.js';

function integerQuery(min, max, fallback) {
    return z.string()
        .regex(/^\d+$/)
        .transform(Number)
        .pipe(z.number().int().min(min).max(max))
        .optional()
        .transform((value) => value ?? fallback);
}

const overviewSchema = z.object({
    lowStockThreshold: integerQuery(1, 100, 5),
}).strict();

const salesSchema = z.object({
    period: z.enum([
        '7d',
        '30d',
        '90d',
        '12m',
    ]).optional().default('30d'),
}).strict();

const recentOrdersSchema = z.object({
    limit: integerQuery(1, 50, 10),
}).strict();

const topBooksSchema = z.object({
    limit: integerQuery(1, 20, 5),

    period: z.enum([
        '7d',
        '30d',
        '90d',
        '12m',
    ]).optional().default('30d'),
}).strict();

const alertsSchema = z.object({
    threshold: integerQuery(1, 100, 5),
    limit: integerQuery(1, 50, 10),
}).strict();

function validateQuery(schema) {
    return function dashboardQueryValidator(
        req,
        _res,
        next,
    ) {
        const result = schema.safeParse(req.query);

        if (!result.success) {
            return next(
                ApiError.badRequest(
                    'Invalid dashboard query parameters.',
                    'DASHBOARD_VALIDATION_ERROR',
                ),
            );
        }

        req.dashboardQuery = result.data;

        return next();
    };
}

export const validateDashboardOverview =
    validateQuery(overviewSchema);

export const validateDashboardSales =
    validateQuery(salesSchema);

export const validateDashboardRecentOrders =
    validateQuery(recentOrdersSchema);

export const validateDashboardTopBooks =
    validateQuery(topBooksSchema);

export const validateDashboardAlerts =
    validateQuery(alertsSchema);
