import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    listBlogCategories,
    getBlogCategory,
    createBlogCategory,
    updateBlogCategory,
    changeBlogCategoryStatus,
    deleteBlogCategory,
} from './categories.service.js';

function categoryId(req) {
    return req.adminBlogCategoryParams.categoryId;
}

export const listBlogCategoriesController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await listBlogCategories(
                req.adminBlogCategoryQuery,
            ),
        ),
);

export const getBlogCategoryController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await getBlogCategory(categoryId(req)),
        ),
);

export const createBlogCategoryController = asyncHandler(
    async (req, res) =>
        sendCreated(
            res,
            await createBlogCategory(
                req.adminBlogCategoryInput,
            ),
            { message: 'Blog category created.' },
        ),
);

export const updateBlogCategoryController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await updateBlogCategory(
                categoryId(req),
                req.adminBlogCategoryInput,
            ),
            { message: 'Blog category updated.' },
        ),
);

export const changeBlogCategoryStatusController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await changeBlogCategoryStatus(
                categoryId(req),
                req.adminBlogCategoryInput,
            ),
            { message: 'Category status updated.' },
        ),
);

export const deleteBlogCategoryController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await deleteBlogCategory(categoryId(req)),
            { message: 'Blog category deleted.' },
        ),
);
