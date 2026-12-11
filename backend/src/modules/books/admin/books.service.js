import {
    withTransaction,
} from '../../../config/database.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import * as repository from './books.repository.js';

export function createCatalogueSlug(
    value,
    maximumLength,
) {
    const slug = value
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, maximumLength)
        .replace(/-+$/g, '');

    if (!slug) {
        throw ApiError.badRequest(
            'Provide a valid URL slug.',
            'INVALID_CATALOGUE_SLUG',
        );
    }

    return slug;
}

export function normalizeCatalogueError(error) {
    if (error instanceof ApiError) {
        return error;
    }

    if (
        error?.code === 'DATABASE_DUPLICATE_ENTRY'
        || error?.code === 'ER_DUP_ENTRY'
    ) {
        return ApiError.conflict(
            'The supplied slug or ISBN is already in use.',
            'CATALOGUE_DUPLICATE_ENTRY',
        );
    }

    if (
        error?.code === 'DATABASE_REFERENCE_NOT_FOUND'
        || error?.code === 'ER_NO_REFERENCED_ROW_2'
    ) {
        return ApiError.conflict(
            'A referenced catalogue record no longer exists.',
            'CATALOGUE_REFERENCE_NOT_FOUND',
        );
    }

    if (
        error?.code === 'DATABASE_REFERENCE_CONFLICT'
        || error?.code === 'ER_ROW_IS_REFERENCED_2'
    ) {
        return ApiError.conflict(
            'This record is referenced by another record.',
            'CATALOGUE_REFERENCE_CONFLICT',
        );
    }

    if (
        error?.code === 'DATABASE_TRANSACTION_CONFLICT'
    ) {
        return ApiError.conflict(
            'The catalogue changed concurrently. Please retry.',
            'CATALOGUE_TRANSACTION_CONFLICT',
        );
    }

    return error;
}

function bookNotFound() {
    return ApiError.notFound(
        'Book not found.',
        'BOOK_NOT_FOUND',
    );
}

function toMinorUnits(value) {
    const [whole, fraction = ''] =
        String(value).split('.');

    return BigInt(whole) * 100n
        + BigInt(fraction.padEnd(2, '0'));
}

function validatePrices(price, compareAtPrice) {
    if (
        compareAtPrice !== null
        && compareAtPrice !== undefined
        && toMinorUnits(compareAtPrice)
            < toMinorUnits(price)
    ) {
        throw ApiError.badRequest(
            'Compare-at price cannot be below the selling price.',
            'INVALID_BOOK_PRICE_RANGE',
        );
    }
}

async function validateCategory(
    tx,
    categoryId,
    requireActive,
) {
    if (categoryId === null) {
        return;
    }

    const category =
        await repository.lockBookCategory(
            tx,
            categoryId,
        );

    if (!category) {
        throw ApiError.notFound(
            'Book category not found.',
            'BOOK_CATEGORY_NOT_FOUND',
        );
    }

    if (
        requireActive
        && Number(category.isActive) !== 1
    ) {
        throw ApiError.conflict(
            'A published book cannot be assigned to an inactive category.',
            'BOOK_CATEGORY_INACTIVE',
        );
    }
}

export async function getAdminBooks(options) {
    return repository.listAdminBooks(options);
}

export async function getAdminBook(id) {
    const book =
        await repository.findAdminBook(id);

    if (!book) {
        throw bookNotFound();
    }

    return book;
}

export async function createBook(data) {
    try {
        return await withTransaction(
            async (tx) => {
                const payload = {
                    ...data,

                    categoryId:
                        data.categoryId ?? null,

                    slug: data.slug
                        ?? createCatalogueSlug(
                            data.title,
                            255,
                        ),

                    language:
                        data.language ?? 'English',

                    isFeatured:
                        data.isFeatured ?? false,

                    status: 'draft',
                };

                validatePrices(
                    payload.price,
                    payload.compareAtPrice,
                );

                await validateCategory(
                    tx,
                    payload.categoryId,
                    false,
                );

                return repository.insertAdminBook(
                    tx,
                    payload,
                );
            },
        );
    } catch (error) {
        throw normalizeCatalogueError(error);
    }
}

export async function updateBook(id, data) {
    try {
        return await withTransaction(
            async (tx) => {
                const current =
                    await repository.lockAdminBook(
                        tx,
                        id,
                    );

                if (!current) {
                    throw bookNotFound();
                }

                const price =
                    data.price ?? current.price;

                const compareAtPrice =
                    Object.hasOwn(
                        data,
                        'compareAtPrice',
                    )
                        ? data.compareAtPrice
                        : current.compareAtPrice;

                validatePrices(
                    price,
                    compareAtPrice,
                );

                if (
                    Object.hasOwn(data, 'categoryId')
                ) {
                    await validateCategory(
                        tx,
                        data.categoryId,
                        current.status === 'published',
                    );
                }

                return repository.updateAdminBook(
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

export async function changeBookStatus(
    id,
    status,
) {
    try {
        return await withTransaction(
            async (tx) => {
                const current =
                    await repository.lockAdminBook(
                        tx,
                        id,
                    );

                if (!current) {
                    throw bookNotFound();
                }

                if (status === 'published') {
                    validatePrices(
                        current.price,
                        current.compareAtPrice,
                    );

                    await validateCategory(
                        tx,
                        current.categoryId,
                        true,
                    );
                }

                return repository.updateAdminBook(
                    tx,
                    id,
                    {
                        status,
                    },
                );
            },
        );
    } catch (error) {
        throw normalizeCatalogueError(error);
    }
}

export async function changeBookFeatured(
    id,
    isFeatured,
) {
    return updateBook(id, {
        isFeatured,
    });
}
