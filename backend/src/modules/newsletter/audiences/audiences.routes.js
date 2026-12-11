import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    applyNewsletterResponseHeaders,
} from '../newsletter.controller.js';

import * as controller from './audiences.controller.js';

const router = Router();

router.use((req, res, next) => {
    applyNewsletterResponseHeaders(res);
    next();
});

router.use(authenticateAdmin);

router.get(
    '/segments',
    controller.listSegmentsController,
);

router.post(
    '/segments',
    controller.createSegmentController,
);

router.get(
    '/segments/:id',
    controller.getSegmentController,
);

router.patch(
    '/segments/:id',
    controller.updateSegmentController,
);

router.delete(
    '/segments/:id',
    controller.deleteSegmentController,
);

router.post(
    '/segments/:id/activate',
    controller.activateSegmentController,
);

router.post(
    '/segments/:id/archive',
    controller.archiveSegmentController,
);

router.get(
    '/segments/:id/members',
    controller.listMembersController,
);

router.post(
    '/segments/:id/members',
    controller.addMembersController,
);

router.post(
    '/segments/:id/members/remove',
    controller.removeMembersController,
);

router.post(
    '/audiences/preview',
    controller.previewAudienceController,
);

export const adminNewsletterAudiencesRouter = router;

export default adminNewsletterAudiencesRouter;
