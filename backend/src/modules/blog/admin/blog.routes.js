import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    validateBlogList,
    validateBlogArticleId,
    validateCreateBlogArticle,
    validateUpdateBlogArticle,
    validateBlogPublication,
    validateBlogFeatured,
    validateEmptyBlogQuery,
} from './blog.validation.js';

import {
    getBlogOverviewController,
    listBlogArticlesController,
    getBlogArticleController,
    createBlogArticleController,
    updateBlogArticleController,
    changeBlogArticleStatusController,
    changeBlogArticleFeaturedController,
} from './blog.controller.js';

export function createAdminBlogRouter() {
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
        '/overview',
        validateEmptyBlogQuery,
        getBlogOverviewController,
    );

    router.get(
        '/',
        validateBlogList,
        listBlogArticlesController,
    );

    router.post(
        '/',
        validateEmptyBlogQuery,
        validateCreateBlogArticle,
        createBlogArticleController,
    );

    router.get(
        '/:articleId',
        validateBlogArticleId,
        validateEmptyBlogQuery,
        getBlogArticleController,
    );

    router.patch(
        '/:articleId',
        validateBlogArticleId,
        validateEmptyBlogQuery,
        validateUpdateBlogArticle,
        updateBlogArticleController,
    );

    router.patch(
        '/:articleId/status',
        validateBlogArticleId,
        validateEmptyBlogQuery,
        validateBlogPublication,
        changeBlogArticleStatusController,
    );

    router.patch(
        '/:articleId/featured',
        validateBlogArticleId,
        validateEmptyBlogQuery,
        validateBlogFeatured,
        changeBlogArticleFeaturedController,
    );

    return router;
}

export const adminBlogRouter = createAdminBlogRouter();

export default adminBlogRouter;
