import { ApiError } from '../../../utils/api-error.js';

import {
    INVENTORY_LIMITS,
    INVENTORY_MOVEMENT_TYPES,
    INVENTORY_RESERVATION_STATUSES,
} from '../inventory.constants.js';

const LIMITS = INVENTORY_LIMITS;

function invalid(message) {
    throw new ApiError(400, message, {
        code: 'ADMIN_INVENTORY_INVALID_INPUT',
    });
}

function object(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        invalid('Invalid request data.');
    }

    return value;
}

function allowFields(value, fields) {
    for (const key of Object.keys(value)) {
        if (!fields.includes(key)) {
            invalid(`Unsupported field: ${key}.`);
        }
    }
}

export function validateInventoryId(value, field = 'bookId') {
    if (
        typeof value !== 'string'
        || !/^[1-9]\d{0,19}$/.test(value)
        || BigInt(value) > BigInt(LIMITS.MAX_UNSIGNED_BIGINT)
    ) {
        invalid(`Invalid ${field}.`);
    }

    return value;
}

function optionalId(value, field) {
    return value === undefined
        ? null
        : validateInventoryId(value, field);
}

function integer(value, field, minimum, maximum, fallback) {
    if (value === undefined && fallback !== undefined) {
        return fallback;
    }

    if (
        typeof value !== 'number'
        && (
            typeof value !== 'string'
            || !/^-?\d+$/.test(value)
        )
    ) {
        invalid(`Invalid ${field}.`);
    }

    const result = Number(value);

    if (
        !Number.isSafeInteger(result)
        || result < minimum
        || result > maximum
    ) {
        invalid(`Invalid ${field}.`);
    }

    return result;
}

function text(value, field, maximum, required = false) {
    if (value === undefined && !required) {
        return null;
    }

    if (typeof value !== 'string') {
        invalid(`Invalid ${field}.`);
    }

    const result = value.trim();

    if (result.length > maximum || (required && !result)) {
        invalid(`Invalid ${field}.`);
    }

    return result || null;
}

function choice(value, field, allowed, fallback = null) {
    if (value === undefined) {
        return fallback;
    }

    if (typeof value !== 'string' || !allowed.includes(value)) {
        invalid(`Invalid ${field}.`);
    }

    return value;
}

function pagination(query) {
    return {
        page: integer(query.page, 'page', 1, 100000, 1),
        limit: integer(query.limit, 'limit', 1, 100, 25),
    };
}

export function validateInventoryOverview(query = {}) {
    object(query);

    allowFields(query, ['lowStockThreshold']);

    return {
        lowStockThreshold: integer(
            query.lowStockThreshold,
            'lowStockThreshold',
            1,
            1000,
            5,
        ),
    };
}

export function validateInventoryList(query = {}) {
    object(query);

    allowFields(query, [
        'search',
        'availability',
        'status',
        'categoryId',
        'sort',
        'page',
        'limit',
        'lowStockThreshold',
    ]);

    return {
        ...pagination(query),

        search: text(query.search, 'search', 150),

        categoryId: optionalId(query.categoryId, 'categoryId'),

        status: choice(
            query.status,
            'status',
            ['draft', 'published', 'archived'],
        ),

        availability: choice(
            query.availability,
            'availability',
            ['all', 'in_stock', 'low_stock', 'out_of_stock'],
            'all',
        ),

        sort: choice(
            query.sort,
            'sort',
            ['title_asc', 'title_desc', 'stock_asc', 'stock_desc', 'updated'],
            'stock_asc',
        ),

        lowStockThreshold: integer(
            query.lowStockThreshold,
            'lowStockThreshold',
            1,
            1000,
            5,
        ),
    };
}

export function validateInventoryMovements(query = {}) {
    object(query);

    allowFields(query, [
        'bookId',
        'orderId',
        'movementType',
        'beforeId',
        'limit',
    ]);

    return {
        bookId: optionalId(query.bookId, 'bookId'),

        orderId: optionalId(query.orderId, 'orderId'),

        beforeId: optionalId(query.beforeId, 'beforeId'),

        movementType: choice(
            query.movementType,
            'movementType',
            Object.values(INVENTORY_MOVEMENT_TYPES),
        ),

        limit: integer(query.limit, 'limit', 1, 100, 25),
    };
}

export function validateInventoryReservations(query = {}) {
    object(query);

    allowFields(query, [
        'bookId',
        'orderId',
        'status',
        'beforeId',
        'limit',
    ]);

    return {
        bookId: optionalId(query.bookId, 'bookId'),

        orderId: optionalId(query.orderId, 'orderId'),

        beforeId: optionalId(query.beforeId, 'beforeId'),

        status: choice(
            query.status,
            'status',
            Object.values(INVENTORY_RESERVATION_STATUSES),
            'reserved',
        ),

        limit: integer(query.limit, 'limit', 1, 100, 25),
    };
}

function mutationFields(body) {
    const idempotencyKey = text(
        body.idempotencyKey,
        'idempotencyKey',
        80,
        true,
    );

    if (!/^[A-Za-z0-9_-]{16,80}$/.test(idempotencyKey)) {
        invalid('Invalid idempotency key.');
    }

    return {
        reason: text(body.reason, 'reason', 500, true),
        idempotencyKey,
    };
}

export function validateInventoryRestock(body) {
    object(body);

    allowFields(body, [
        'quantity',
        'reason',
        'idempotencyKey',
    ]);

    const quantity = integer(
        body.quantity,
        'quantity',
        1,
        LIMITS.MAX_QUANTITY,
    );

    return {
        ...mutationFields(body),
        movementType: 'restock',
        quantity,
        quantityDelta: quantity,
    };
}

export function validateInventoryAdjustment(body) {
    object(body);

    allowFields(body, [
        'adjustment',
        'type',
        'reason',
        'idempotencyKey',
    ]);

    const adjustment = integer(
        body.adjustment,
        'adjustment',
        -LIMITS.MAX_QUANTITY,
        LIMITS.MAX_QUANTITY,
    );

    if (adjustment === 0) {
        invalid('Adjustment must not be zero.');
    }

    const type = choice(
        body.type,
        'type',
        ['adjustment', 'damage', 'loss'],
        'adjustment',
    );

    if (type !== 'adjustment' && adjustment > 0) {
        invalid('Damaged or lost stock must decrease inventory.');
    }

    const movementType = type === 'adjustment'
        ? (
            adjustment > 0
                ? 'adjustment_increase'
                : 'adjustment_decrease'
        )
        : type;

    return {
        ...mutationFields(body),
        movementType,
        quantity: Math.abs(adjustment),
        quantityDelta: adjustment,
    };
}
