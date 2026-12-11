import { Router } from 'express';

import {
    authenticateAdmin,
} from '../../../middleware/authenticate-admin.js';

import {
    getSupportOverviewController,
    listSupportController,
    getSupportController,
    createSupportController,
    updateSupportController,
    deleteSupportController,
    updateMessageStatusController,
    updateArticleStatusController,
} from './support.controller.js';

import {
    validateId,
    validateMessageList,
    validateFaqList,
    validateCategoryList,
    validateArticleList,
    validateMessageStatus,
    validateCreateFaq,
    validateUpdateFaq,
    validateCreateCategory,
    validateUpdateCategory,
    validateCreateArticle,
    validateUpdateArticle,
    validateArticleStatus,
} from './support.validation.js';

export function createAdminSupportRouter() {
    const router = Router();

    router.use(authenticateAdmin);

    router.use((req, res, next) => {
        res.setHeader(
            'Cache-Control',
            'private, no-store',
        );

        next();
    });

    // ==============================================
    // Overview
    // ==============================================

    router.get(
        '/overview',
        getSupportOverviewController,
    );

    // ==============================================
    // Customer enquiries
    // ==============================================

    router.get(
        '/messages',
        validateMessageList,
        listSupportController('messages'),
    );

    router.get(
        '/messages/:id',
        validateId,
        getSupportController('messages'),
    );

    router.patch(
        '/messages/:id/status',
        validateId,
        validateMessageStatus,
        updateMessageStatusController,
    );

    // ==============================================
    // Frequently asked questions
    // ==============================================

    router.get(
        '/faqs',
        validateFaqList,
        listSupportController('faqs'),
    );

    router.post(
        '/faqs',
        validateCreateFaq,
        createSupportController('faqs'),
    );

    router.get(
        '/faqs/:id',
        validateId,
        getSupportController('faqs'),
    );

    router.patch(
        '/faqs/:id',
        validateId,
        validateUpdateFaq,
        updateSupportController('faqs'),
    );

    router.delete(
        '/faqs/:id',
        validateId,
        deleteSupportController('faqs'),
    );

    // ==============================================
    // Knowledge base categories
    // ==============================================

    router.get(
        '/categories',
        validateCategoryList,
        listSupportController('categories'),
    );

    router.post(
        '/categories',
        validateCreateCategory,
        createSupportController('categories'),
    );

    router.get(
        '/categories/:id',
        validateId,
        getSupportController('categories'),
    );

    router.patch(
        '/categories/:id',
        validateId,
        validateUpdateCategory,
        updateSupportController('categories'),
    );

    router.delete(
        '/categories/:id',
        validateId,
        deleteSupportController('categories'),
    );

    // ==============================================
    // Knowledge base articles
    // ==============================================

    router.get(
        '/articles',
        validateArticleList,
        listSupportController('articles'),
    );

    router.post(
        '/articles',
        validateCreateArticle,
        createSupportController('articles'),
    );

    router.get(
        '/articles/:id',
        validateId,
        getSupportController('articles'),
    );

    router.patch(
        '/articles/:id',
        validateId,
        validateUpdateArticle,
        updateSupportController('articles'),
    );

    router.patch(
        '/articles/:id/status',
        validateId,
        validateArticleStatus,
        updateArticleStatusController,
    );

    router.delete(
        '/articles/:id',
        validateId,
        deleteSupportController('articles'),
    );

    return router;
}

export const adminSupportRouter =
    createAdminSupportRouter();

export default adminSupportRouter;
