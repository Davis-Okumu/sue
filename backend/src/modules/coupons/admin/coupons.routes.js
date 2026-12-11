import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    getCouponOverviewController,
    listCouponsController,
    getCouponController,
    createCouponController,
    updateCouponController,
    updateCouponStatusController,
    deleteCouponController,
    listCouponOrdersController,
} from './coupons.controller.js';

import {
    validateCouponId,
    validateCouponList,
    validateCreateCoupon,
    validateUpdateCoupon,
    validateCouponStatus,
    validateCouponOrders,
} from './coupons.validation.js';

export function createAdminCouponsRouter() {
    const router = Router();

    router.use(authenticateAdmin);

    router.use((req, res, next) => {
        res.setHeader(
            'Cache-Control',
            'private, no-store',
        );

        next();
    });

    router.get(
        '/overview',
        getCouponOverviewController,
    );

    router.get(
        '/',
        validateCouponList,
        listCouponsController,
    );

    router.post(
        '/',
        validateCreateCoupon,
        createCouponController,
    );

    router.get(
        '/:couponId/orders',
        validateCouponId,
        validateCouponOrders,
        listCouponOrdersController,
    );

    router.patch(
        '/:couponId/status',
        validateCouponId,
        validateCouponStatus,
        updateCouponStatusController,
    );

    router.get(
        '/:couponId',
        validateCouponId,
        getCouponController,
    );

    router.patch(
        '/:couponId',
        validateCouponId,
        validateUpdateCoupon,
        updateCouponController,
    );

    router.delete(
        '/:couponId',
        validateCouponId,
        deleteCouponController,
    );

    return router;
}

export const adminCouponsRouter =
    createAdminCouponsRouter();

export default adminCouponsRouter;
