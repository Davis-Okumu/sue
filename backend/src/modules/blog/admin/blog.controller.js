import {
    sendOk,
    sendCreated,
} from '../../../utils/api-response.js';

import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    getBlogOverview,
    listBlogArticles,
    getBlogArticle,
    createBlogArticle,
    updateBlogArticle,
    changeBlogArticleStatus,
    changeBlogArticleFeatured,
} from './blog.service.js';

function articleId(req) {
    return req.adminBlogParams.articleId;
}

export const getBlogOverviewController = asyncHandler(
    async (req, res) =>
        sendOk(res, await getBlogOverview()),
);

export const listBlogArticlesController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await listBlogArticles(req.adminBlogQuery),
        ),
);

export const getBlogArticleController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await getBlogArticle(articleId(req)),
        ),
);

export const createBlogArticleController = asyncHandler(
    async (req, res) =>
        sendCreated(
            res,
            await createBlogArticle(req.adminBlogInput),
            { message: 'Blog article created.' },
        ),
);

export const updateBlogArticleController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await updateBlogArticle(
                articleId(req),
                req.adminBlogInput,
            ),
            { message: 'Blog article updated.' },
        ),
);

export const changeBlogArticleStatusController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await changeBlogArticleStatus(
                articleId(req),
                req.adminBlogInput,
            ),
            { message: 'Article status updated.' },
        ),
);

export const changeBlogArticleFeaturedController = asyncHandler(
    async (req, res) =>
        sendOk(
            res,
            await changeBlogArticleFeatured(
                articleId(req),
                req.adminBlogInput,
            ),
            { message: 'Featured status updated.' },
        ),
);
