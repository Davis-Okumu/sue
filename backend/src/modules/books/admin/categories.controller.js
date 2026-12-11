import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import * as service from './categories.service.js';

export const listCategoriesController =
    asyncHandler(async (req, res) => {
        const result =
            await service.getAdminCategories(
                req.adminInput.query,
            );

        return sendOk(res, result);
    });

export const getCategoryController =
    asyncHandler(async (req, res) => {
        const category =
            await service.getAdminCategory(
                req.adminInput.params.id,
            );

        return sendOk(res, { category });
    });

export const createCategoryController =
    asyncHandler(async (req, res) => {
        const category =
            await service.createCategory(
                req.adminInput.body,
            );

        return sendCreated(
            res,
            { category },
            {
                message: 'Category created successfully.',
            },
        );
    });

export const updateCategoryController =
    asyncHandler(async (req, res) => {
        const category =
            await service.updateCategory(
                req.adminInput.params.id,
                req.adminInput.body,
            );

        return sendOk(
            res,
            { category },
            {
                message: 'Category updated successfully.',
            },
        );
    });

export const updateCategoryStatusController =
    asyncHandler(async (req, res) => {
        const category =
            await service.changeCategoryStatus(
                req.adminInput.params.id,
                req.adminInput.body.isActive,
            );

        return sendOk(
            res,
            { category },
            {
                message: 'Category status updated.',
            },
        );
    });

export const deleteCategoryController =
    asyncHandler(async (req, res) => {
        const result =
            await service.removeCategory(
                req.adminInput.params.id,
            );

        return sendOk(
            res,
            result,
            {
                message: 'Category deleted successfully.',
            },
        );
    });
