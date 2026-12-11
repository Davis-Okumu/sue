import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    sendOk,
} from '../../../utils/api-response.js';

import {
    validateAdminPaymentId,
    validateAdminPaymentList,
    validateAdminPaymentOverview,
    validateAdminRefund,
    validateAdminReconciliation,
} from './payments.validation.js';

import {
    getPaymentsOverview,
    getPaymentsList,
    getRefundsList,
    getPaymentDetails,
    refundPayment,
    reconcilePayment,
} from './payments.service.js';

export const getPaymentsOverviewController = asyncHandler(
    async (req, res) => {
        const options = validateAdminPaymentOverview(
            req.query,
        );

        return sendOk(
            res,
            await getPaymentsOverview(options),
        );
    },
);

export const listPaymentsController = asyncHandler(
    async (req, res) => {
        const options = validateAdminPaymentList(
            req.query,
        );

        return sendOk(
            res,
            await getPaymentsList(options),
        );
    },
);

export const listRefundsController = asyncHandler(
    async (req, res) => {
        const options = validateAdminPaymentList(
            req.query,
            { refundsOnly: true },
        );

        return sendOk(
            res,
            await getRefundsList(options),
        );
    },
);

export const getPaymentController = asyncHandler(
    async (req, res) => {
        const paymentId = validateAdminPaymentId(
            req.params.paymentId,
        );

        return sendOk(
            res,
            await getPaymentDetails(paymentId),
        );
    },
);

export const refundPaymentController = asyncHandler(
    async (req, res) => {
        const result = await refundPayment({
            paymentId: validateAdminPaymentId(
                req.params.paymentId,
            ),

            ...validateAdminRefund(req.body),
        });

        return sendOk(res, result);
    },
);

export const reconcilePaymentController = asyncHandler(
    async (req, res) => {
        const result = await reconcilePayment({
            paymentId: validateAdminPaymentId(
                req.params.paymentId,
            ),

            ...validateAdminReconciliation(
                req.body ?? {},
            ),
        });

        return sendOk(res, result);
    },
);
