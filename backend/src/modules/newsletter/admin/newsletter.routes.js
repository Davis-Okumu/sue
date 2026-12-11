import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    applyNewsletterResponseHeaders,
} from '../newsletter.controller.js';

import {
    validateNewsletterOverview,
    validateNewsletterList,
    validateNewsletterDetails,
    validateNewsletterDelivery,
    validateNewsletterExport,
    validateNewsletterUnsubscribe,
} from './newsletter.validation.js';

import {
    getNewsletterOverviewController,
    listNewsletterSubscribersController,
    getNewsletterSubscriberController,
    getNewsletterDeliveryController,
    exportNewsletterSubscribersController,
    unsubscribeNewsletterSubscriberController,
} from './newsletter.controller.js';

import {
    adminNewsletterTemplatesRouter,
} from '../templates/templates.routes.js';

import {
    adminNewsletterCampaignsRouter,
} from '../campaigns/campaigns.routes.js';

import {
    adminNewsletterAudiencesRouter,
} from '../audiences/audiences.routes.js';

const router = Router();

router.use((req, res, next) => {
    applyNewsletterResponseHeaders(res);
    next();
});

router.use(authenticateAdmin);

router.get(
    '/overview',
    validateNewsletterOverview,
    getNewsletterOverviewController,
);

router.get(
    '/subscribers',
    validateNewsletterList,
    listNewsletterSubscribersController,
);

router.get(
    '/subscribers/export',
    validateNewsletterExport,
    exportNewsletterSubscribersController,
);

router.get(
    '/subscribers/:id',
    validateNewsletterDetails,
    getNewsletterSubscriberController,
);

router.get(
    '/subscribers/:id/delivery',
    validateNewsletterDelivery,
    getNewsletterDeliveryController,
);

router.patch(
    '/subscribers/:id/unsubscribe',
    validateNewsletterUnsubscribe,
    unsubscribeNewsletterSubscriberController,
);

router.use('/templates', adminNewsletterTemplatesRouter);

router.use('/campaigns', adminNewsletterCampaignsRouter);

// The audience router declares /segments and /audiences/preview.
router.use(adminNewsletterAudiencesRouter);

export const adminNewsletterRouter = router;

export default adminNewsletterRouter;
