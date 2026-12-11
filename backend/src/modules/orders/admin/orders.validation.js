import { ApiError } from '../../../utils/api-error.js';

import {
    ORDER_STATUSES,
    ORDER_PAYMENT_STATUSES,
    ORDER_SORT_OPTIONS,
    normalizeOrderIdentifier,
    normalizeOrderPagination,
} from '../orders.repository.js';

function invalid(message) {
    throw new ApiError(400, message, {
        code: 'ADMIN_ORDERS_INVALID_INPUT',
    });
}

function validateObject(value, fields) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        invalid('Invalid request data.');
    }

    for (const key of Object.keys(value)) {
        if (!fields.includes(key)) {
            invalid(`Unsupported field: ${key}.`);
        }
    }
}

function optionalText(value, field, maximum) {
    if (value === undefined) {
        return null;
    }

    if (
        typeof value !== 'string'
        || value.trim().length > maximum
        || /[\u0000-\u001F\u007F]/.test(value)
    ) {
        invalid(`Invalid ${field}.`);
    }

    return value.trim() || null;
}

function requiredText(value, field, maximum) {
    const result = optionalText(value, field, maximum);

    if (!result) {
        invalid(`${field} is required.`);
    }

    return result;
}

function choice(value, field, allowed, fallback = null) {
    if (value === undefined) {
        return fallback;
    }

    if (!allowed.includes(value)) {
        invalid(`Invalid ${field}.`);
    }

    return value;
}

function date(value, field) {
    if (value === undefined) {
        return null;
    }

    if (
        typeof value !== 'string'
        || !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        invalid(`Invalid ${field}.`);
    }

    const parsed = new Date(`${value}T00:00:00.000Z`);

    if (
        Number.isNaN(parsed.getTime())
        || parsed.toISOString().slice(0, 10) !== value
    ) {
        invalid(`Invalid ${field}.`);
    }

    return value;
}

export function validateAdminOrderId(value) {
    return normalizeOrderIdentifier(value, 'orderId');
}

export function validateAdminOrderList(query = {}) {
    validateObject(query, [
        'page',
        'limit',
        'search',
        'status',
        'paymentStatus',
        'customerId',
        'createdFrom',
        'createdTo',
        'sort',
    ]);

    const pagination = normalizeOrderPagination({
        page: query.page ?? 1,
        limit: query.limit ?? 25,
    });

    const createdFrom = date(
        query.createdFrom,
        'createdFrom',
    );

    const createdTo = date(
        query.createdTo,
        'createdTo',
    );

    if (
        createdFrom
        && createdTo
        && createdFrom > createdTo
    ) {
        invalid('Invalid date range.');
    }

    return {
        ...pagination,

        search: optionalText(
            query.search,
            'search',
            200,
        ),

        status: choice(
            query.status,
            'status',
            Object.values(ORDER_STATUSES),
        ),

        paymentStatus: choice(
            query.paymentStatus,
            'paymentStatus',
            Object.values(ORDER_PAYMENT_STATUSES),
        ),

        customerId: query.customerId === undefined
            ? null
            : normalizeOrderIdentifier(
                query.customerId,
                'customerId',
            ),

        sort: choice(
            query.sort,
            'sort',
            Object.keys(ORDER_SORT_OPTIONS),
            'newest',
        ),

        createdFrom,
        createdTo,
    };
}

export function validateAdminOrderStatus(body) {
    validateObject(body, ['status']);

    return {
        status: choice(
            body.status,
            'status',
            ['processing', 'delivered'],
        ),
    };
}

export function validateAdminOrderCancellation(body) {
    validateObject(body, ['reason']);

    return {
        reason: requiredText(
            body.reason,
            'reason',
            500,
        ),
    };
}

export function validateAdminOrderFulfilment(body) {
    validateObject(body, [
        'trackingNumber',
        'trackingUrl',
    ]);

    const trackingNumber = optionalText(
        body.trackingNumber,
        'trackingNumber',
        150,
    );

    const trackingUrl = optionalText(
        body.trackingUrl,
        'trackingUrl',
        1000,
    );

    if (trackingUrl) {
        let url;

        try {
            url = new URL(trackingUrl);
        } catch {
            invalid('Invalid tracking URL.');
        }

        if (
            url.protocol !== 'https:'
            || url.username
            || url.password
        ) {
            invalid('Tracking URL must use HTTPS.');
        }
    }

    return {
        trackingNumber,
        trackingUrl,
    };
}
