import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    validateAdminOrderId,
    validateAdminOrderList,
    validateAdminOrderStatus,
    validateAdminOrderCancellation,
    validateAdminOrderFulfilment,
} from './orders.validation.js';

import {
    getOrdersOverview,
    getOrdersList,
    getOrderDetails,
    getOrderPayments,
    getOrderInventory,
    changeOrderStatus,
    cancelOrder,
    fulfilOrder,
} from './orders.service.js';

export const getOrdersOverviewController = asyncHandler(
    async (req, res) => {
        return sendOk(
            res,
            await getOrdersOverview(),
        );
    },
);

export const listOrdersController = asyncHandler(
    async (req, res) => {
        const options = validateAdminOrderList(req.query);

        return sendOk(
            res,
            await getOrdersList(options),
        );
    },
);

export const getOrderController = asyncHandler(
    async (req, res) => {
        const orderId = validateAdminOrderId(
            req.params.orderId,
        );

        return sendOk(
            res,
            await getOrderDetails(orderId),
        );
    },
);

export const getOrderPaymentsController = asyncHandler(
    async (req, res) => {
        const orderId = validateAdminOrderId(
            req.params.orderId,
        );

        return sendOk(
            res,
            await getOrderPayments(orderId),
        );
    },
);

export const getOrderInventoryController = asyncHandler(
    async (req, res) => {
        const orderId = validateAdminOrderId(
            req.params.orderId,
        );

        return sendOk(
            res,
            await getOrderInventory(orderId),
        );
    },
);

export const updateOrderStatusController = asyncHandler(
    async (req, res) => {
        const result = await changeOrderStatus({
            orderId: validateAdminOrderId(
                req.params.orderId,
            ),
            ...validateAdminOrderStatus(req.body),
        });

        return sendOk(res, result);
    },
);

export const cancelOrderController = asyncHandler(
    async (req, res) => {
        const result = await cancelOrder({
            orderId: validateAdminOrderId(
                req.params.orderId,
            ),
            ...validateAdminOrderCancellation(req.body),
        });

        return sendOk(res, result);
    },
);

export const fulfilOrderController = asyncHandler(
    async (req, res) => {
        const result = await fulfilOrder({
            orderId: validateAdminOrderId(
                req.params.orderId,
            ),
            ...validateAdminOrderFulfilment(req.body),
        });

        return sendOk(res, result);
    },
);
