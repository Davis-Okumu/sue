import { Router } from 'express';
import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/api-response.js';
import { listSandboxAttempts } from '../providers/sandbox-checkout.service.js';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    getPaymentsOverviewController,
    listPaymentsController,
    listRefundsController,
    getPaymentController,
    refundPaymentController,
    reconcilePaymentController,
} from './payments.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
});

router.get('/sandbox-attempts', asyncHandler(async (_req, res) => sendSuccess(res, await listSandboxAttempts())));

router.get(
    '/overview',
    getPaymentsOverviewController,
);

router.get(
    '/refunds',
    listRefundsController,
);

router.get(
    '/',
    listPaymentsController,
);

router.get(
    '/:paymentId',
    getPaymentController,
);

router.post(
    '/:paymentId/refund',
    refundPaymentController,
);

router.post(
    '/:paymentId/reconcile',
    reconcilePaymentController,
);

export const adminPaymentsRouter = router;

export default router;
