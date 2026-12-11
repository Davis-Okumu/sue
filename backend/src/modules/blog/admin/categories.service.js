import { ApiError } from '../../../utils/api-error.js';

import {
    listAdminBlogCategories,
    getAdminBlogCategory,
    createAdminBlogCategory,
    updateAdminBlogCategory,
    changeAdminBlogCategoryStatus,
    deleteAdminBlogCategory,
} from './categories.repository.js';

async function perform(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error.code === 'DATABASE_DUPLICATE_ENTRY') {
            throw ApiError.conflict(
                'A category with this slug already exists.',
                'BLOG_CATEGORY_SLUG_EXISTS',
            );
        }

        throw error;
    }
}

export function listBlogCategories(input) {
    return listAdminBlogCategories(input);
}

export function getBlogCategory(categoryId) {
    return getAdminBlogCategory(categoryId);
}

export function createBlogCategory(input) {
    return perform(
        () => createAdminBlogCategory(input),
    );
}

export function updateBlogCategory(categoryId, input) {
    return perform(
        () => updateAdminBlogCategory(categoryId, input),
    );
}

export function changeBlogCategoryStatus(categoryId, input) {
    return changeAdminBlogCategoryStatus(
        categoryId,
        input.isActive,
    );
}

export function deleteBlogCategory(categoryId) {
    return deleteAdminBlogCategory(categoryId);
}
