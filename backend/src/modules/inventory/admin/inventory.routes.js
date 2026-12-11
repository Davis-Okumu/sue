import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    getInventoryOverviewController,
    listInventoryController,
    getInventoryBookController,
    listInventoryMovementsController,
    listBookInventoryMovementsController,
    listInventoryReservationsController,
    restockInventoryController,
    adjustInventoryController,
} from './inventory.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.get(
    '/overview',
    getInventoryOverviewController,
);

router.get(
    '/movements',
    listInventoryMovementsController,
);

router.get(
    '/reservations',
    listInventoryReservationsController,
);

router.get(
    '/',
    listInventoryController,
);

router.get(
    '/:bookId/movements',
    listBookInventoryMovementsController,
);

router.get(
    '/:bookId',
    getInventoryBookController,
);

router.post(
    '/:bookId/restock',
    restockInventoryController,
);

router.post(
    '/:bookId/adjust',
    adjustInventoryController,
);

export const adminInventoryRouter = router;

export default router;
