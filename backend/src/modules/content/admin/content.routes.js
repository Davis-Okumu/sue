import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    contentResponseHeaders,
} from '../content.controller.js';

import {
    validateContentList,
    validateContentDetails,
    validateContentUpdate,
} from './content.validation.js';

import {
    listPagesController,
    getPageController,
    updatePageController,
    updatePageStatusController,
} from './content.controller.js';

const router = Router();

router.use(contentResponseHeaders);
router.use(authenticateAdmin);

router.get(
    '/pages',
    validateContentList,
    listPagesController,
);

router.get(
    '/pages/:pageKey',
    validateContentDetails,
    getPageController,
);

router.patch(
    '/pages/:pageKey',
    validateContentUpdate,
    updatePageController,
);

router.patch(
    '/pages/:pageKey/status',
    updatePageStatusController,
);

export const adminContentRouter = router;

export default adminContentRouter;
