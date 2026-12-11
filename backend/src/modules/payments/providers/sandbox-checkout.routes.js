import { Router } from 'express';
import { authenticateCustomer, getAuthenticatedCustomerId } from '../../../middleware/authenticate.js';
import { asyncHandler } from '../../../utils/async-handler.js';
import { sendSuccess } from '../../../utils/api-response.js';
import { ApiError } from '../../../utils/api-error.js';
import { sandboxCheckoutConfig, requireOwnedSandboxOrder, initiateSandboxOrder, verifySandboxOrder } from './sandbox-checkout.service.js';

const router = Router();
router.use(authenticateCustomer);
router.get('/:orderId/config', asyncHandler(async (req, res) => {
    const config = sandboxCheckoutConfig(req.params.orderId);
    if (config.enabled) await requireOwnedSandboxOrder(getAuthenticatedCustomerId(req), req.params.orderId);
    return sendSuccess(res, config);
}));
router.post('/:orderId/initiate', asyncHandler(async (req, res) => {
    if (!req.body || Object.keys(req.body).length !== 1 || typeof req.body.method !== 'string') {
        throw ApiError.badRequest('Select a test method only.');
    }
    return sendSuccess(res, await initiateSandboxOrder({
        customerId: getAuthenticatedCustomerId(req), orderId: req.params.orderId, method: req.body.method,
    }));
}));
router.post('/:orderId/verify', asyncHandler(async (req, res) => sendSuccess(res, await verifySandboxOrder({
    customerId: getAuthenticatedCustomerId(req), orderId: req.params.orderId,
}))));
export default router;
