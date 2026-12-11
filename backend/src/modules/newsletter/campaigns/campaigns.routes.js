import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    applyNewsletterResponseHeaders,
} from '../newsletter.controller.js';

import * as controller from './campaigns.controller.js';

const router = Router();

router.use((req, res, next) => {
    applyNewsletterResponseHeaders(res);
    next();
});

router.use(authenticateAdmin);

router.get('/', controller.listCampaignsController);

router.post('/', controller.createCampaignController);

router.get('/:id', controller.getCampaignController);

router.patch('/:id', controller.updateCampaignController);

router.delete('/:id', controller.deleteCampaignController);

router.post(
    '/:id/duplicate',
    controller.duplicateCampaignController,
);

router.get(
    '/:id/preview',
    controller.previewCampaignController,
);

router.post(
    '/:id/approve',
    controller.approveCampaignController,
);

router.post(
    '/:id/schedule',
    controller.scheduleCampaignController,
);

router.post(
    '/:id/send',
    controller.sendCampaignController,
);

router.post(
    '/:id/test',
    controller.testCampaignController,
);

router.post(
    '/:id/cancel',
    controller.cancelCampaignController,
);

router.get(
    '/:id/recipients',
    controller.listCampaignRecipientsController,
);

router.get(
    '/:id/analytics',
    controller.getCampaignAnalyticsController,
);

export const adminNewsletterCampaignsRouter = router;

export default adminNewsletterCampaignsRouter;
