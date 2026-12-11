import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateAdminRequest,
    idParamsSchema,
} from './books.validation.js';

import {
    listCategoriesSchema,
    createCategorySchema,
    updateCategorySchema,
    categoryStatusSchema,
} from './categories.validation.js';

import {
    listCategoriesController,
    getCategoryController,
    createCategoryController,
    updateCategoryController,
    updateCategoryStatusController,
    deleteCategoryController,
} from './categories.controller.js';

const router = Router();

router.use(authenticateAdmin);

router.get(
    '/',
    validateAdminRequest({
        query: listCategoriesSchema,
    }),
    listCategoriesController,
);

router.get(
    '/:id',
    validateAdminRequest({
        params: idParamsSchema,
    }),
    getCategoryController,
);

router.post(
    '/',
    validateAdminRequest({
        body: createCategorySchema,
    }),
    createCategoryController,
);

router.patch(
    '/:id',
    validateAdminRequest({
        params: idParamsSchema,
        body: updateCategorySchema,
    }),
    updateCategoryController,
);

router.patch(
    '/:id/status',
    validateAdminRequest({
        params: idParamsSchema,
        body: categoryStatusSchema,
    }),
    updateCategoryStatusController,
);

router.delete(
    '/:id',
    validateAdminRequest({
        params: idParamsSchema,
    }),
    deleteCategoryController,
);

export const adminCategoriesRouter = router;

export default router;
