/* =========================================================
   SUE - Inventory Service

   Shared transaction orchestration for checkout,
   payments, order cancellation and inventory release.
========================================================= */

import {
    withTransaction,
    queryOne,
} from '../../config/database.js';

import {
    INVENTORY_RESERVATION_STATUSES,
    INVENTORY_RELEASE_REASONS,
    INVENTORY_MOVEMENT_SOURCES,
    INVENTORY_LIMITS,
    INVENTORY_ERROR_CODES,
} from './inventory.constants.js';

import {
    InventoryRepositoryError,
    lockInventoryOrder,
    getOrderReservations,
    reserveOrderInventory,
    commitOrderInventory,
    releaseOrderInventory,
    listExpiredInventoryOrders,
    listInventoryMovements,
    getBookInventorySummary,
    listOrderInventoryReservations,
} from './inventory.repository.js';

const STATUS = INVENTORY_RESERVATION_STATUSES;
const RELEASE = INVENTORY_RELEASE_REASONS;
const SOURCE = INVENTORY_MOVEMENT_SOURCES;
const LIMITS = INVENTORY_LIMITS;
const ERRORS = INVENTORY_ERROR_CODES;


// ==================================================
// SERVICE ERROR CODES
// ==================================================

export const INVENTORY_SERVICE_ERROR_CODES =
    Object.freeze({
        ...ERRORS,

        SERVICE_UNAVAILABLE:
            'INVENTORY_SERVICE_UNAVAILABLE',

        INVALID_OPERATION:
            'INVENTORY_INVALID_OPERATION',

        OPERATION_FAILED:
            'INVENTORY_OPERATION_FAILED',

        TRANSACTION_REQUIRED:
            'INVENTORY_TRANSACTION_REQUIRED',

        SCHEMA_NOT_READY:
            'INVENTORY_SCHEMA_NOT_READY',

        CANCELLED:
            'INVENTORY_OPERATION_CANCELLED',
    });

const SERVICE_ERRORS = INVENTORY_SERVICE_ERROR_CODES;


// ==================================================
// SERVICE ERROR CLASS
// ==================================================

export class InventoryServiceError extends Error {
    constructor(
        code,
        message,
        {
            statusCode = 500,
            details = null,
            cause = null,
        } = {},
    ) {
        super(
            message,
            cause ? { cause } : undefined,
        );

        this.name = 'InventoryServiceError';
        this.code = code;
        this.statusCode = statusCode;
        this.details = details;
    }
}


// ==================================================
// ERROR STATUS MAPPING
// ==================================================

const ERROR_STATUS_CODES = Object.freeze(
    Object.fromEntries(
        [
            [ERRORS.INVALID_INPUT, 400],

            [ERRORS.ORDER_NOT_FOUND, 404],
            [ERRORS.BOOK_NOT_FOUND, 404],

            [ERRORS.RESERVATION_NOT_FOUND, 409],
            [ERRORS.BOOK_UNAVAILABLE, 409],
            [ERRORS.INSUFFICIENT_STOCK, 409],
            [ERRORS.STOCK_OVERFLOW, 409],
            [ERRORS.INVALID_ORDER_STATE, 409],
            [ERRORS.INVALID_PAYMENT_STATE, 409],
            [ERRORS.PAYMENT_PROTECTED, 409],
            [ERRORS.ORDER_EXPIRED, 409],
            [ERRORS.ORDER_NOT_EXPIRED, 409],
            [ERRORS.RESERVATION_CONFLICT, 409],
            [ERRORS.INVALID_RESERVATION_STATE, 409],
            [ERRORS.ORDER_ITEMS_MISSING, 409],

            [ERRORS.DATA_INCONSISTENT, 500],
            [ERRORS.INVALID_TRANSACTION, 500],
            [ERRORS.MUTATION_FAILED, 500],

            [SERVICE_ERRORS.TRANSACTION_REQUIRED, 500],
            [SERVICE_ERRORS.INVALID_OPERATION, 400],
            [SERVICE_ERRORS.SCHEMA_NOT_READY, 503],
            [SERVICE_ERRORS.SERVICE_UNAVAILABLE, 503],
            [SERVICE_ERRORS.OPERATION_FAILED, 500],
            [SERVICE_ERRORS.CANCELLED, 503],
        ].filter(
            ([code]) => typeof code === 'string',
        ),
    ),
);


// ==================================================
// ERROR NORMALIZATION
// ==================================================

export function normalizeInventoryServiceError(error) {
    if (error instanceof InventoryServiceError) {
        return error;
    }

    if (error instanceof InventoryRepositoryError) {
        const statusCode =
            ERROR_STATUS_CODES[error.code] ?? 500;

        return new InventoryServiceError(
            error.code ?? SERVICE_ERRORS.OPERATION_FAILED,

            statusCode >= 500
                ? 'An inventory operation failed.'
                : error.message,

            {
                statusCode,

                details:
                    statusCode < 500
                        ? error.details ?? null
                        : null,

                cause: error,
            },
        );
    }

    return new InventoryServiceError(
        SERVICE_ERRORS.OPERATION_FAILED,

        'An inventory operation could not be completed.',

        {
            statusCode: 500,
            cause: error,
        },
    );
}


function fail(
    code,
    message,
    details = null,
) {
    const normalizedCode =
        code ?? SERVICE_ERRORS.OPERATION_FAILED;

    throw new InventoryServiceError(
        normalizedCode,
        message,
        {
            statusCode:
                ERROR_STATUS_CODES[normalizedCode] ?? 500,

            details,
        },
    );
}


// ==================================================
// INPUT VALIDATION
// ==================================================

function normalizeId(value, field = 'id') {
    if (
        typeof value !== 'number'
        && typeof value !== 'string'
        && typeof value !== 'bigint'
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
        );
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
        );
    }

    const normalized = String(value).trim();

    if (!/^[1-9]\d{0,19}$/.test(normalized)) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
        );
    }

    const maximum =
        BigInt(
            LIMITS.MAX_UNSIGNED_BIGINT
            ?? '18446744073709551615',
        );

    if (BigInt(normalized) > maximum) {
        fail(
            ERRORS.INVALID_INPUT,
            `${field} exceeds the supported range.`,
        );
    }

    return normalized;
}


function normalizeLimit(
    value,
    defaultValue,
    maximum,
) {
    const normalized =
        value === undefined
            ? defaultValue
            : value;

    if (
        !Number.isSafeInteger(normalized)
        || normalized < 1
        || normalized > maximum
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory query limit.',
        );
    }

    return normalized;
}


function requireTransaction(transaction) {
    if (
        !transaction
        || typeof transaction.queryOne !== 'function'
        || typeof transaction.queryMany !== 'function'
        || typeof transaction.execute !== 'function'
    ) {
        fail(
            SERVICE_ERRORS.TRANSACTION_REQUIRED,
            'An active shared database transaction is required.',
        );
    }

    return transaction;
}


function normalizeQuantity(value) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        fail(
            ERRORS.DATA_INCONSISTENT,
            'An inventory quantity is invalid.',
        );
    }

    const normalized = String(value);

    if (!/^[1-9]\d*$/.test(normalized)) {
        fail(
            ERRORS.DATA_INCONSISTENT,
            'An inventory quantity is invalid.',
        );
    }

    return BigInt(normalized);
}


// ==================================================
// CANCELLATION AND LOCK OWNERSHIP
// ==================================================

async function assertOperationActive({
    signal = null,
    assertLockOwnership = null,
} = {}) {
    if (signal?.aborted) {
        fail(
            SERVICE_ERRORS.CANCELLED,
            'The inventory operation was cancelled.',
        );
    }

    if (assertLockOwnership !== null) {
        if (typeof assertLockOwnership !== 'function') {
            fail(
                ERRORS.INVALID_INPUT,
                'Invalid inventory lock ownership callback.',
            );
        }

        await assertLockOwnership();
    }

    if (signal?.aborted) {
        fail(
            SERVICE_ERRORS.CANCELLED,
            'The inventory operation was cancelled.',
        );
    }
}


// ==================================================
// SCHEMA READINESS
// ==================================================

const REQUIRED_SCHEMA_COLUMNS = Object.freeze({
    books: Object.freeze([
        'id',
        'status',
        'stock_quantity',
    ]),

    orders: Object.freeze([
        'id',
        'status',
        'payment_status',
        'expires_at',
    ]),

    order_items: Object.freeze([
        'id',
        'order_id',
        'book_id',
        'quantity',
    ]),

    payments: Object.freeze([
        'id',
        'order_id',
        'status',
    ]),

    inventory_reservations: Object.freeze([
        'id',
        'order_id',
        'book_id',
        'quantity',
        'status',
        'expires_at',
        'reserved_at',
        'committed_at',
        'released_at',
        'release_reason',
        'created_at',
        'updated_at',
    ]),

    inventory_movements: Object.freeze([
        'id',
        'book_id',
        'order_id',
        'reservation_id',
        'movement_type',
        'quantity',
        'quantity_delta',
        'stock_before',
        'stock_after',
        'source',
        'reference',
        'reason',
        'idempotency_key',
        'created_at',
    ]),
});


const REQUIRED_UNIQUE_INDEXES = Object.freeze([
    {
        table: 'inventory_reservations',
        name: 'uq_inventory_reservation_order_book',
        columns: 'order_id,book_id',
    },

    {
        table: 'inventory_movements',
        name: 'uq_inventory_movement_idempotency',
        columns: 'idempotency_key',
    },

    {
        table: 'inventory_movements',
        name: 'uq_inventory_reservation_movement',
        columns: 'reservation_id,movement_type',
    },
]);


export async function checkInventorySchemaReadiness() {
    try {
        const missingColumns = [];
        const missingIndexes = [];
        const invalidStorageEngines = [];

        for (
            const [table, columns]
            of Object.entries(REQUIRED_SCHEMA_COLUMNS)
        ) {
            const tableInfo = await queryOne(
                `
                SELECT ENGINE AS storage_engine

                FROM information_schema.TABLES

                WHERE TABLE_SCHEMA = DATABASE()
                AND TABLE_NAME = ?

                LIMIT 1
                `,
                [table],
            );

            if (
                !tableInfo
                || String(
                    tableInfo.storage_engine,
                ).toUpperCase() !== 'INNODB'
            ) {
                invalidStorageEngines.push(table);
            }

            const placeholders =
                columns.map(() => '?').join(', ');

            const result = await queryOne(
                `
                SELECT COUNT(*) AS column_count

                FROM information_schema.COLUMNS

                WHERE TABLE_SCHEMA = DATABASE()
                AND TABLE_NAME = ?
                AND COLUMN_NAME IN (${placeholders})
                `,
                [table, ...columns],
            );

            if (
                Number(result?.column_count ?? 0)
                !== columns.length
            ) {
                missingColumns.push(table);
            }
        }

        for (const index of REQUIRED_UNIQUE_INDEXES) {
            const result = await queryOne(
                `
                SELECT
                    NON_UNIQUE AS non_unique,

                    GROUP_CONCAT(
                        COLUMN_NAME
                        ORDER BY SEQ_IN_INDEX
                        SEPARATOR ','
                    ) AS index_columns

                FROM information_schema.STATISTICS

                WHERE TABLE_SCHEMA = DATABASE()
                AND TABLE_NAME = ?
                AND INDEX_NAME = ?

                GROUP BY NON_UNIQUE
                `,
                [index.table, index.name],
            );

            if (
                !result
                || Number(result.non_unique) !== 0
                || result.index_columns !== index.columns
            ) {
                missingIndexes.push(index.name);
            }
        }

        const ready =
            missingColumns.length === 0
            && missingIndexes.length === 0
            && invalidStorageEngines.length === 0;

        return {
            ready,

            code: ready
                ? null
                : SERVICE_ERRORS.SCHEMA_NOT_READY,

            missingColumns,
            missingIndexes,
            invalidStorageEngines,
        };
    } catch {
        return {
            ready: false,

            code: SERVICE_ERRORS.SERVICE_UNAVAILABLE,

            missingColumns: [],
            missingIndexes: [],
            invalidStorageEngines: [],
        };
    }
}


export async function assertInventorySchemaReady() {
    const readiness =
        await checkInventorySchemaReadiness();

    if (!readiness.ready) {
        fail(
            readiness.code,
            'The inventory database schema is not ready.',
        );
    }

    return readiness;
}


// ==================================================
// SHARED TRANSACTION EXECUTION
// ==================================================

async function executeInventoryOperation(
    transaction,
    operation,
    context = {},
) {
    requireTransaction(transaction);

    if (typeof operation !== 'function') {
        fail(
            SERVICE_ERRORS.INVALID_OPERATION,
            'Invalid inventory operation.',
        );
    }

    try {
        await assertOperationActive(context);

        const result = await operation(transaction);

        await assertOperationActive(context);

        return result;
    } catch (error) {
        throw normalizeInventoryServiceError(error);
    }
}


// ==================================================
// CHECKOUT INVENTORY RESERVATION
// ==================================================

export async function reserveCheckoutInventory(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId, 'orderId');

    return executeInventoryOperation(
        transaction,

        async (tx) => {
            const result =
                await reserveOrderInventory(
                    tx,
                    { orderId: id },
                );

            if (!Array.isArray(result?.reservations)) {
                fail(
                    ERRORS.DATA_INCONSISTENT,
                    'Invalid inventory reservation result.',
                );
            }

            if (result.reservations.length === 0) {
                fail(
                    ERRORS.ORDER_ITEMS_MISSING,
                    'No inventory reservations were created.',
                );
            }

            const totalQuantity =
                result.reservations.reduce(
                    (total, reservation) =>
                        total + normalizeQuantity(
                            reservation.quantity,
                        ),
                    0n,
                );

            return {
                orderId: id,

                status: STATUS.RESERVED,

                alreadyReserved:
                    result.alreadyReserved === true,

                reservationCount:
                    result.reservations.length,

                reservedQuantity:
                    totalQuantity.toString(),

                reservations:
                    result.reservations,
            };
        },

        { signal },
    );
}


// ==================================================
// PAID ORDER INVENTORY COMMITMENT
// ==================================================

export async function commitPaidOrderInventory(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId, 'orderId');

    return executeInventoryOperation(
        transaction,

        async (tx) => {
            const result =
                await commitOrderInventory(
                    tx,
                    { orderId: id },
                );

            return {
                orderId: id,

                status: STATUS.COMMITTED,

                alreadyCommitted:
                    result.alreadyCommitted === true,

                committedReservations:
                    result.committed,
            };
        },

        { signal },
    );
}


// ==================================================
// INTERNAL ORDER INVENTORY RELEASE
// ==================================================

async function releaseInventoryForOrder(
    transaction,
    {
        orderId,
        reason,
        source,
        signal = null,
        assertLockOwnership = null,
    },
) {
    const id = normalizeId(orderId, 'orderId');

    if (
        typeof reason !== 'string'
        || !Object.values(RELEASE).includes(reason)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory release reason.',
        );
    }

    if (
        typeof source !== 'string'
        || !Object.values(SOURCE).includes(source)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory movement source.',
        );
    }

    return executeInventoryOperation(
        transaction,

        async (tx) => {
            const result =
                await releaseOrderInventory(
                    tx,
                    {
                        orderId: id,
                        reason,
                        source,
                    },
                );

            return {
                orderId: id,

                status:
                    result.hasReservations
                        ? STATUS.RELEASED
                        : null,

                reason,

                hasReservations:
                    result.hasReservations === true,

                alreadyReleased:
                    result.alreadyReleased === true,

                releasedReservations:
                    result.released,

                restoredQuantity:
                    result.restoredQuantity,
            };
        },

        {
            signal,
            assertLockOwnership,
        },
    );
}


// ==================================================
// CANCELLED ORDER INVENTORY
// ==================================================

export async function releaseCancelledOrderInventory(
    transaction,
    {
        orderId,
        source = SOURCE.CUSTOMER,
        signal = null,
    } = {},
) {
    if (
        ![
            SOURCE.CUSTOMER,
            SOURCE.ADMINISTRATOR,
            SOURCE.SYSTEM,
        ].filter(
            (value) => typeof value === 'string',
        ).includes(source)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid order cancellation source.',
        );
    }

    const id = normalizeId(orderId, 'orderId');

    return executeInventoryOperation(
        transaction,

        async (tx) => {
            const order = await lockInventoryOrder(
                tx,
                id,
            );

            if (order.status !== 'cancelled') {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The order must be cancelled before releasing inventory.',
                );
            }

            return releaseInventoryForOrder(
                tx,
                {
                    orderId: id,
                    reason: RELEASE.ORDER_CANCELLED,
                    source,
                    signal,
                },
            );
        },

        { signal },
    );
}


// ==================================================
// FAILED PAYMENT INVENTORY
// ==================================================

export async function releaseFailedPaymentInventory(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId, 'orderId');

    return executeInventoryOperation(
        transaction,

        async (tx) => {
            const order = await lockInventoryOrder(
                tx,
                id,
            );

            if (
                order.status !== 'cancelled'
                || order.paymentStatus !== 'failed'
            ) {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The failed-payment order must be cancelled before releasing inventory.',
                );
            }

            return releaseInventoryForOrder(
                tx,
                {
                    orderId: id,
                    reason: RELEASE.PAYMENT_FAILED,
                    source: SOURCE.PAYMENT,
                    signal,
                },
            );
        },

        { signal },
    );
}


// ==================================================
// EXPIRED ORDER INVENTORY
// ==================================================

export async function releaseExpiredOrderInventory(
    transaction,
    {
        orderId,
        signal = null,
        assertLockOwnership = null,
    } = {},
) {
    const id = normalizeId(orderId, 'orderId');

    const context = {
        signal,
        assertLockOwnership,
    };

    return executeInventoryOperation(
        transaction,

        async (tx) => {
            const order = await lockInventoryOrder(
                tx,
                id,
            );

            if (order.status !== 'cancelled') {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'The expired order must be cancelled before releasing inventory.',
                );
            }

            if (!order.isExpired) {
                fail(
                    ERRORS.ORDER_NOT_EXPIRED,
                    'The order has not expired.',
                );
            }

            return releaseInventoryForOrder(
                tx,
                {
                    orderId: id,
                    reason: RELEASE.ORDER_EXPIRED,
                    source: SOURCE.BACKGROUND_JOB,
                    ...context,
                },
            );
        },

        context,
    );
}


// ==================================================
// ADMINISTRATIVE INVENTORY RELEASE
// ==================================================

export async function releaseAdministrativeOrderInventory(
    transaction,
    {
        orderId,
        signal = null,
    } = {},
) {
    const id = normalizeId(orderId, 'orderId');

    return executeInventoryOperation(
        transaction,

        async (tx) => {
            const order = await lockInventoryOrder(
                tx,
                id,
            );

            if (order.status !== 'cancelled') {
                fail(
                    ERRORS.INVALID_ORDER_STATE,
                    'Administrative inventory release requires a cancelled order.',
                );
            }

            return releaseInventoryForOrder(
                tx,
                {
                    orderId: id,
                    reason: RELEASE.ADMINISTRATIVE,
                    source: SOURCE.ADMINISTRATOR,
                    signal,
                },
            );
        },

        { signal },
    );
}


// ==================================================
// INVENTORY RESERVATION STATE
// ==================================================

function summarizeReservations(
    orderId,
    reservations,
) {
    if (!Array.isArray(reservations)) {
        fail(
            ERRORS.DATA_INCONSISTENT,
            'Invalid inventory reservation collection.',
        );
    }

    const quantities = {
        reserved: 0n,
        committed: 0n,
        released: 0n,
    };

    const counts = {
        reserved: 0,
        committed: 0,
        released: 0,
    };

    for (const reservation of reservations) {
        if (
            !Object.hasOwn(counts, reservation.status)
            || !Object.values(STATUS).includes(
                reservation.status,
            )
        ) {
            fail(
                ERRORS.DATA_INCONSISTENT,
                'An inventory reservation has an invalid state.',
            );
        }

        quantities[reservation.status] +=
            normalizeQuantity(reservation.quantity);

        counts[reservation.status] += 1;
    }

    const activeStatuses =
        Object.keys(counts).filter(
            (status) => counts[status] > 0,
        );

    let state = 'none';

    if (activeStatuses.length === 1) {
        state = activeStatuses[0];
    } else if (activeStatuses.length > 1) {
        state = 'inconsistent';
    }

    return {
        orderId,
        state,

        hasReservations:
            reservations.length > 0,

        reservationCount:
            reservations.length,

        reservedCount:
            counts.reserved,

        committedCount:
            counts.committed,

        releasedCount:
            counts.released,

        reservedQuantity:
            quantities.reserved.toString(),

        committedQuantity:
            quantities.committed.toString(),

        releasedQuantity:
            quantities.released.toString(),

        totalQuantity: (
            quantities.reserved
            + quantities.committed
            + quantities.released
        ).toString(),

        reservations,
    };
}


export async function getOrderInventoryState(
    orderId,
    {
        transaction = null,
    } = {},
) {
    const id = normalizeId(orderId, 'orderId');

    async function readState(tx) {
        await lockInventoryOrder(
            tx,
            id,
        );

        const reservations =
            await getOrderReservations(
                tx,
                id,
            );

        return summarizeReservations(
            id,
            reservations,
        );
    }

    try {
        if (transaction !== null) {
            requireTransaction(transaction);

            return await readState(transaction);
        }

        return await withTransaction(
            async (tx) => readState(tx),
        );
    } catch (error) {
        throw normalizeInventoryServiceError(error);
    }
}


// ==================================================
// RESERVATION COMPLETENESS VALIDATION
// ==================================================

async function assertReservationCompleteness(
    transaction,
    orderId,
    reservations,
) {
    const orderItems = await transaction.queryMany(
        `
        SELECT
            book_id,
            quantity

        FROM order_items

        WHERE order_id = ?

        ORDER BY id ASC

        FOR UPDATE
        `,
        [orderId],
    );

    if (
        !Array.isArray(orderItems)
        || orderItems.length === 0
    ) {
        fail(
            ERRORS.ORDER_ITEMS_MISSING,
            'The order does not contain inventory items.',
        );
    }

    const expected = new Map();
    const actual = new Map();

    for (const item of orderItems) {
        if (item.book_id === null) {
            fail(
                ERRORS.DATA_INCONSISTENT,
                'An order item is missing its book reference.',
            );
        }

        const bookId = normalizeId(
            item.book_id,
            'bookId',
        );

        const quantity =
            normalizeQuantity(item.quantity);

        expected.set(
            bookId,
            (expected.get(bookId) ?? 0n) + quantity,
        );
    }

    for (const reservation of reservations) {
        const bookId = normalizeId(
            reservation.bookId
                ?? reservation.book_id,
            'bookId',
        );

        if (actual.has(bookId)) {
            fail(
                ERRORS.RESERVATION_CONFLICT,
                'Duplicate inventory reservations were detected.',
            );
        }

        actual.set(
            bookId,
            normalizeQuantity(reservation.quantity),
        );
    }

    if (expected.size !== actual.size) {
        fail(
            ERRORS.INVALID_RESERVATION_STATE,
            'The inventory reservation set is incomplete.',
        );
    }

    for (const [bookId, quantity] of expected) {
        if (actual.get(bookId) !== quantity) {
            fail(
                ERRORS.INVALID_RESERVATION_STATE,
                'Reserved quantities do not match the order items.',
            );
        }
    }
}


// ==================================================
// ASSERT COMPLETE RESERVED STATE
// ==================================================

export async function assertOrderInventoryReserved(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const inventory =
        await getOrderInventoryState(
            orderId,
            { transaction },
        );

    if (
        !inventory.hasReservations
        || inventory.state !== STATUS.RESERVED
    ) {
        fail(
            ERRORS.INVALID_RESERVATION_STATE,
            'The order does not have an active inventory reservation set.',
        );
    }

    await assertReservationCompleteness(
        transaction,
        inventory.orderId,
        inventory.reservations,
    );

    return inventory;
}


// ==================================================
// ASSERT COMPLETE COMMITTED STATE
// ==================================================

export async function assertOrderInventoryCommitted(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const inventory =
        await getOrderInventoryState(
            orderId,
            { transaction },
        );

    if (
        !inventory.hasReservations
        || inventory.state !== STATUS.COMMITTED
    ) {
        fail(
            ERRORS.INVALID_RESERVATION_STATE,
            'The order inventory has not been committed.',
        );
    }

    await assertReservationCompleteness(
        transaction,
        inventory.orderId,
        inventory.reservations,
    );

    return inventory;
}


// ==================================================
// EXPIRED ORDER CANDIDATE DISCOVERY
// ==================================================

export async function getExpiredInventoryCandidates({
    limit = LIMITS.DEFAULT_BATCH_SIZE ?? 100,
    signal = null,
    assertLockOwnership = null,
} = {}) {
    const batchSize = normalizeLimit(
        limit,
        LIMITS.DEFAULT_BATCH_SIZE ?? 100,
        LIMITS.MAX_BATCH_SIZE ?? 500,
    );

    const context = {
        signal,
        assertLockOwnership,
    };

    try {
        await assertOperationActive(context);

        const candidates =
            await listExpiredInventoryOrders({
                limit: batchSize,
            });

        await assertOperationActive(context);

        if (!Array.isArray(candidates)) {
            fail(
                ERRORS.DATA_INCONSISTENT,
                'Invalid expired inventory candidate result.',
            );
        }

        return {
            candidates,

            count: candidates.length,

            limit: batchSize,

            mayHaveMore:
                candidates.length === batchSize,
        };
    } catch (error) {
        throw normalizeInventoryServiceError(error);
    }
}


// ==================================================
// BOOK INVENTORY READ SERVICE
// ==================================================

export async function getBookStockSummary(bookId) {
    const id = normalizeId(bookId, 'bookId');

    try {
        const summary =
            await getBookInventorySummary(id);

        if (!summary) {
            fail(
                ERRORS.BOOK_NOT_FOUND,
                'The requested book does not exist.',
            );
        }

        return summary;
    } catch (error) {
        throw normalizeInventoryServiceError(error);
    }
}


// ==================================================
// INVENTORY MOVEMENT READ SERVICE
// ==================================================

export async function getInventoryMovementHistory({
    bookId = null,
    orderId = null,
    movementType = null,
    beforeId = null,
    limit = LIMITS.DEFAULT_PAGE_SIZE ?? 50,
} = {}) {
    const pageSize = normalizeLimit(
        limit,
        LIMITS.DEFAULT_PAGE_SIZE ?? 50,
        LIMITS.MAX_PAGE_SIZE ?? 100,
    );

    try {
        return await listInventoryMovements({
            bookId:
                bookId === null
                    ? null
                    : normalizeId(bookId, 'bookId'),

            orderId:
                orderId === null
                    ? null
                    : normalizeId(orderId, 'orderId'),

            movementType,

            beforeId:
                beforeId === null
                    ? null
                    : normalizeId(beforeId, 'beforeId'),

            limit: pageSize,
        });
    } catch (error) {
        throw normalizeInventoryServiceError(error);
    }
}


// ==================================================
// ORDER RESERVATION HISTORY
// ==================================================

export async function getOrderReservationHistory(
    orderId,
) {
    const id = normalizeId(orderId, 'orderId');

    try {
        const reservations =
            await listOrderInventoryReservations(id);

        return summarizeReservations(
            id,
            reservations,
        );
    } catch (error) {
        throw normalizeInventoryServiceError(error);
    }
}


// ==================================================
// SERVICE CAPABILITY MANIFEST
// ==================================================

export function getInventoryServiceCapabilities() {
    return Object.freeze({
        reservation: true,

        commitment: true,

        cancellationRelease: true,

        failedPaymentRelease: true,

        expiredOrderRelease: true,

        administrativeRelease: true,

        reservationHistory: true,

        movementHistory: true,

        stockSummary: true,

        schemaReadiness: true,

        reservationCompletenessValidation: true,

        sharedTransactionsRequired: true,

        standaloneInventoryMutations: false,

        automaticOrderCancellation: false,

        automaticPaymentSettlement: false,

        automaticExpiryProcessing: false,

        administrativeStockAdjustments: false,

        automaticRefundRestocking: false,
    });
}
