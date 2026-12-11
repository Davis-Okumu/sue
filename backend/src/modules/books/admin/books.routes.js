import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateAdminRequest,
    idParamsSchema,
    listBooksSchema,
    createBookSchema,
    updateBookSchema,
    bookStatusUpdateSchema,
    bookFeaturedUpdateSchema,
} from './books.validation.js';

import {
    listBooksController,
    getBookController,
    createBookController,
    updateBookController,
    updateBookStatusController,
    updateBookFeaturedController,
} from './books.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.get(
    '/',
    validateAdminRequest({
        query: listBooksSchema,
    }),
    listBooksController,
);

router.get(
    '/:id',
    validateAdminRequest({
        params: idParamsSchema,
    }),
    getBookController,
);

router.post(
    '/',
    validateAdminRequest({
        body: createBookSchema,
    }),
    createBookController,
);

router.patch(
    '/:id',
    validateAdminRequest({
        params: idParamsSchema,
        body: updateBookSchema,
    }),
    updateBookController,
);

router.patch(
    '/:id/status',
    validateAdminRequest({
        params: idParamsSchema,
        body: bookStatusUpdateSchema,
    }),
    updateBookStatusController,
);

router.patch(
    '/:id/featured',
    validateAdminRequest({
        params: idParamsSchema,
        body: bookFeaturedUpdateSchema,
    }),
    updateBookFeaturedController,
);

export const adminBooksRouter = router;

export default router;
