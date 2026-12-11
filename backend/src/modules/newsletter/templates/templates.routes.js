import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    applyNewsletterResponseHeaders,
} from '../newsletter.controller.js';

import * as controller from './templates.controller.js';

const router = Router();

router.use((req, res, next) => {
    applyNewsletterResponseHeaders(res);
    next();
});

router.use(authenticateAdmin);

router.get('/', controller.listTemplatesController);

router.post('/', controller.createTemplateController);

router.get('/:id', controller.getTemplateController);

router.patch('/:id', controller.updateTemplateController);

router.delete('/:id', controller.deleteTemplateController);

router.post('/:id/draft', controller.createDraftController);

router.patch('/:id/draft', controller.updateDraftController);

router.get('/:id/preview', controller.previewTemplateController);

router.post('/:id/publish', controller.publishTemplateController);

router.post('/:id/duplicate', controller.duplicateTemplateController);

router.post('/:id/archive', controller.archiveTemplateController);

export const adminNewsletterTemplatesRouter = router;

export default adminNewsletterTemplatesRouter;
