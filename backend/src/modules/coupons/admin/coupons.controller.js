import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import * as service from './coupons.service.js';

function id(req) {
    return req.adminCouponInput.params.couponId;
}

export const getCouponOverviewController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.getOverview(),
        );
    },
);

export const listCouponsController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.getCoupons(
                req.adminCouponInput.query,
            ),
        );
    },
);

export const getCouponController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.getCoupon(id(req)),
        );
    },
);

export const createCouponController = asyncHandler(
    async (req, res) => {
        return sendCreated(
            res,
            await service.createCoupon(
                req.adminCouponInput.body,
            ),
        );
    },
);

export const updateCouponController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.editCoupon(
                id(req),
                req.adminCouponInput.body,
            ),
        );
    },
);

export const updateCouponStatusController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.changeCouponStatus(
                id(req),
                req.adminCouponInput.body,
            ),
        );
    },
);

export const deleteCouponController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.removeCoupon(id(req)),
        );
    },
);

export const listCouponOrdersController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await service.getCouponOrders(
                id(req),
                req.adminCouponInput.query,
            ),
        );
    },
);
