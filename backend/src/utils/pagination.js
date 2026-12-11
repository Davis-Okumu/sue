import { apiConfig } from '../config/env.js';

function positiveInteger(value, fallback) {
    const number = Number(value);

    return Number.isSafeInteger(number) && number > 0
        ? number
        : fallback;
}

export function getPagination(query = {}) {
    const page = positiveInteger(query.page, 1);

    const limit = Math.min(
        positiveInteger(
            query.limit,
            apiConfig.defaultPageSize,
        ),
        apiConfig.maxPageSize,
    );

    const offset = (page - 1) * limit;

    if (!Number.isSafeInteger(offset)) {
        throw new RangeError('Pagination offset is too large.');
    }

    return {
        page,
        limit,
        offset,
    };
}

export function getPaginationMetadata({
    page = 1,
    limit = apiConfig.defaultPageSize,
    total = 0,
} = {}) {
    const pagination = getPagination({
        page,
        limit,
    });

    const count = Number(total);

    if (!Number.isSafeInteger(count) || count < 0) {
        throw new RangeError('Invalid total record count.');
    }

    const totalPages = Math.ceil(
        count / pagination.limit,
    );

    const hasNextPage =
        pagination.page < totalPages;

    const hasPreviousPage =
        pagination.page > 1;

    return {
        page: pagination.page,
        limit: pagination.limit,
        total: count,
        totalPages,
        hasNextPage,
        hasPreviousPage,
        nextPage: hasNextPage
            ? pagination.page + 1
            : null,
        previousPage: hasPreviousPage
            ? pagination.page - 1
            : null,
    };
}

export function paginate(
    items = [],
    query = {},
) {
    const pagination = getPagination(query);

    return {
        items: items.slice(
            pagination.offset,
            pagination.offset + pagination.limit,
        ),
        pagination: getPaginationMetadata({
            page: pagination.page,
            limit: pagination.limit,
            total: items.length,
        }),
    };
}
