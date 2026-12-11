import {
    withTransaction,
} from '../../../config/database.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    createCatalogueSlug,
    normalizeCatalogueError,
} from './books.service.js';

import * as repository from './categories.repository.js';

function categoryNotFound() {
    return ApiError.notFound(
        'Book category not found.',
        'BOOK_CATEGORY_NOT_FOUND',
    );
}

export async function getAdminCategories(options) {
    return repository.listAdminCategories(options);
}

export async function getAdminCategory(id) {
    const category =
        await repository.findAdminCategory(id);

    if (!category) {
        throw categoryNotFound();
    }

    return category;
}

export async function createCategory(data) {
    try {
        return await withTransaction(
            async (tx) => {
                return repository.insertAdminCategory(
                    tx,
                    {
                        ...data,

                        slug: data.slug
                            ?? createCatalogueSlug(
                                data.name,
                                180,
                            ),

                        isActive:
                            data.isActive ?? true,

                        sortOrder:
                            data.sortOrder ?? 0,
                    },
                );
            },
        );
    } catch (error) {
        throw normalizeCatalogueError(error);
    }
}

export async function updateCategory(id, data) {
    try {
        return await withTransaction(
            async (tx) => {
                const category =
                    await repository.lockAdminCategory(
                        tx,
                        id,
                    );

                if (!category) {
                    throw categoryNotFound();
                }

                return repository.updateAdminCategory(
                    tx,
                    id,
                    data,
                );
            },
        );
    } catch (error) {
        throw normalizeCatalogueError(error);
    }
}

export async function changeCategoryStatus(
    id,
    isActive,
) {
    return updateCategory(id, {
        isActive,
    });
}

export async function removeCategory(id) {
    try {
        return await withTransaction(
            async (tx) => {
                const category =
                    await repository.lockAdminCategory(
                        tx,
                        id,
                    );

                if (!category) {
                    throw categoryNotFound();
                }

                const reference =
                    await repository.findCategoryBookReference(
                        tx,
                        id,
                    );

                if (reference) {
                    throw ApiError.conflict(
                        'Move books to another category before deleting this category.',
                        'BOOK_CATEGORY_NOT_EMPTY',
                    );
                }

                await repository.deleteAdminCategory(
                    tx,
                    id,
                );

                return {
                    id: String(id),
                    deleted: true,
                };
            },
            {
                isolationLevel: 'READ COMMITTED',
            },
        );
    } catch (error) {
        throw normalizeCatalogueError(error);
    }
}
