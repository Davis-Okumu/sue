import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateBlogCategoryList,
    validateBlogCategoryId,
    validateCreateBlogCategory,
    validateUpdateBlogCategory,
    validateBlogCategoryStatus,
    validateEmptyCategoryQuery,
    validateEmptyCategoryBody,
} from './categories.validation.js';

import {
    listBlogCategoriesController,
    getBlogCategoryController,
    createBlogCategoryController,
    updateBlogCategoryController,
    changeBlogCategoryStatusController,
    deleteBlogCategoryController,
} from './categories.controller.js';

export function createAdminBlogCategoriesRouter() {
    const router = Router();

    router.use(authenticateAdmin);

    router.use((req, res, next) => {
        res.setHeader(
            'Cache-Control',
            'private, no-store',
        );

        next();
    });

    router.get(
        '/',
        validateBlogCategoryList,
        listBlogCategoriesController,
    );

    router.post(
        '/',
        validateEmptyCategoryQuery,
        validateCreateBlogCategory,
        createBlogCategoryController,
    );

    router.get(
        '/:categoryId',
        validateBlogCategoryId,
        validateEmptyCategoryQuery,
        getBlogCategoryController,
    );

    router.patch(
        '/:categoryId',
        validateBlogCategoryId,
        validateEmptyCategoryQuery,
        validateUpdateBlogCategory,
        updateBlogCategoryController,
    );

    router.patch(
        '/:categoryId/status',
        validateBlogCategoryId,
        validateEmptyCategoryQuery,
        validateBlogCategoryStatus,
        changeBlogCategoryStatusController,
    );

    router.delete(
        '/:categoryId',
        validateBlogCategoryId,
        validateEmptyCategoryQuery,
        validateEmptyCategoryBody,
        deleteBlogCategoryController,
    );

    return router;
}

export const adminBlogCategoriesRouter =
    createAdminBlogCategoriesRouter();

export default adminBlogCategoriesRouter;
