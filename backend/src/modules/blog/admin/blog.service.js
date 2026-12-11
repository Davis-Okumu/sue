import { ApiError } from '../../../utils/api-error.js';

import {
    getAdminBlogOverview,
    listAdminBlogArticles,
    getAdminBlogArticle,
    createAdminBlogArticle,
    updateAdminBlogArticle,
    changeAdminBlogArticleStatus,
    changeAdminBlogArticleFeatured,
} from './blog.repository.js';

async function perform(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error.code === 'DATABASE_DUPLICATE_ENTRY') {
            throw ApiError.conflict(
                'An article with this slug already exists.',
                'BLOG_ARTICLE_SLUG_EXISTS',
            );
        }

        throw error;
    }
}

export function getBlogOverview() {
    return getAdminBlogOverview();
}

export function listBlogArticles(input) {
    return listAdminBlogArticles(input);
}

export function getBlogArticle(articleId) {
    return getAdminBlogArticle(articleId);
}

export function createBlogArticle(input) {
    return perform(
        () => createAdminBlogArticle(input),
    );
}

export function updateBlogArticle(articleId, input) {
    return perform(
        () => updateAdminBlogArticle(articleId, input),
    );
}

export function changeBlogArticleStatus(articleId, input) {
    return changeAdminBlogArticleStatus(
        articleId,
        input,
    );
}

export function changeBlogArticleFeatured(
    articleId,
    input,
) {
    return changeAdminBlogArticleFeatured(
        articleId,
        input.isFeatured,
    );
}
