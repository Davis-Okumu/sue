import { ApiError } from '../../../utils/api-error.js';

import {
    PAYMENT_RECORD_STATUSES,
    PAYMENT_TARGET_TYPES,
    normalizePaymentIdentifier,
    normalizePaymentPagination,
    normalizePaymentCurrency,
    normalizePaymentRecordMethod,
} from '../payments.repository.js';

function invalid(message) {
    throw new ApiError(400, message, {
        code: 'ADMIN_PAYMENT_INVALID_INPUT',
    });
}

function validateObject(value, allowed) {
    if (
        !value
        || typeof value !== 'object'
        || Array.isArray(value)
    ) {
        invalid('Invalid request data.');
    }

    for (const key of Object.keys(value)) {
        if (!allowed.includes(key)) {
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

function choice(value, field, allowed, fallback = null) {
    if (value === undefined) {
        return fallback;
    }

    if (!allowed.includes(value)) {
        invalid(`Invalid ${field}.`);
    }

    return value;
}

function optionalDate(value, field) {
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
        || value < '1000-01-01'
        || value > '9999-12-30'
    ) {
        invalid(`Invalid ${field}.`);
    }

    return value;
}

export function validateAdminPaymentId(value) {
    return normalizePaymentIdentifier(
        value,
        'paymentId',
    );
}

export function validateAdminPaymentList(
    query = {},
    { refundsOnly = false } = {},
) {
    validateObject(query, [
        'page',
        'limit',
        'search',
        'status',
        'method',
        'currency',
        'targetType',
        'environment',
        'customerId',
        'createdFrom',
        'createdTo',
        'sort',
    ]);

    const pagination = normalizePaymentPagination({
        page: query.page ?? 1,
        limit: query.limit ?? 25,
    });

    const status = choice(
        query.status,
        'status',
        PAYMENT_RECORD_STATUSES,
    );

    if (
        refundsOnly
        && status !== null
        && status !== 'refunded'
    ) {
        invalid('The refunds endpoint requires refunded status.');
    }

    const createdFrom = optionalDate(
        query.createdFrom,
        'createdFrom',
    );

    const createdTo = optionalDate(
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

        status: refundsOnly ? 'refunded' : status,

        method: query.method === undefined
            ? null
            : normalizePaymentRecordMethod(query.method),

        currency: query.currency === undefined
            ? null
            : normalizePaymentCurrency(query.currency),

        targetType: choice(
            query.targetType,
            'targetType',
            Object.values(PAYMENT_TARGET_TYPES),
        ),

        environment: choice(
            query.environment,
            'environment',
            ['all', 'test', 'live'],
            'all',
        ),

        customerId: query.customerId === undefined
            ? null
            : normalizePaymentIdentifier(
                query.customerId,
                'customerId',
            ),

        createdFrom,
        createdTo,

        sort: choice(
            query.sort,
            'sort',
            [
                'newest',
                'oldest',
                'amount_high',
                'amount_low',
                'recently_updated',
            ],
            'newest',
        ),
    };
}

export function validateAdminPaymentOverview(query = {}) {
    validateObject(query, [
        'createdFrom',
        'createdTo',
        'currency',
    ]);

    const createdFrom = optionalDate(
        query.createdFrom,
        'createdFrom',
    );

    const createdTo = optionalDate(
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
        createdFrom,
        createdTo,

        currency: query.currency === undefined
            ? null
            : normalizePaymentCurrency(query.currency),
    };
}

export function validateAdminRefund(body) {
    validateObject(body, ['reason']);

    const reason = optionalText(
        body.reason,
        'reason',
        500,
    );

    if (!reason) {
        invalid('A refund reason is required.');
    }

    return { reason };
}

export function validateAdminReconciliation(body = {}) {
    validateObject(body, []);

    return {};
}
