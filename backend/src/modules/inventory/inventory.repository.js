/* =========================================================
   SUE - Transactional Inventory Repository

   Mutation functions require a caller-owned transaction.
   They must not be called with an ordinary database pool.
========================================================= */

import {
    queryOne,
    queryMany,
} from '../../config/database.js';

import {
    INVENTORY_RESERVATION_STATUSES,
    INVENTORY_MOVEMENT_TYPES,
    INVENTORY_RELEASE_REASONS,
    INVENTORY_MOVEMENT_SOURCES,
    INVENTORY_ORDER_STATUSES,
    INVENTORY_ORDER_PAYMENT_STATUSES,
    INVENTORY_PAYMENT_STATUSES,
    INVENTORY_LIMITS,
    INVENTORY_ERROR_CODES,
} from './inventory.constants.js';


const RESERVATION =
    INVENTORY_RESERVATION_STATUSES;

const MOVEMENT =
    INVENTORY_MOVEMENT_TYPES;

const RELEASE =
    INVENTORY_RELEASE_REASONS;

const SOURCE =
    INVENTORY_MOVEMENT_SOURCES;

const ORDER =
    INVENTORY_ORDER_STATUSES;

const ORDER_PAYMENT =
    INVENTORY_ORDER_PAYMENT_STATUSES;

const PAYMENT =
    INVENTORY_PAYMENT_STATUSES;

const LIMITS =
    INVENTORY_LIMITS;

const ERRORS =
    INVENTORY_ERROR_CODES;


// ==================================================
// ERROR AND VALIDATION HELPERS
// ==================================================

export class InventoryRepositoryError extends Error {
    constructor(code, message, details = null) {
        super(message);

        this.name = 'InventoryRepositoryError';
        this.code = code;
        this.details = details;
    }
}


function fail(code, message, details = null) {
    throw new InventoryRepositoryError(
        code,
        message,
        details,
    );
}


function requireTransaction(transaction) {
    if (
        !transaction
        || typeof transaction.queryOne !== 'function'
        || typeof transaction.queryMany !== 'function'
        || typeof transaction.execute !== 'function'
    ) {
        fail(
            ERRORS.INVALID_TRANSACTION,
            'An active inventory transaction is required.',
        );
    }

    return transaction;
}


function normalizeId(value, field = 'id') {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
        );
    }

    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
        );
    }

    const text = String(value).trim();

    if (!/^[1-9]\d{0,19}$/.test(text)) {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
        );
    }

    if (
        BigInt(text)
        > BigInt(LIMITS.MAX_UNSIGNED_BIGINT)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            `${field} exceeds the supported range.`,
        );
    }

    return text;
}


function normalizeQuantity(value, allowZero = false) {
    if (
        typeof value !== 'number'
        && typeof value !== 'string'
        && typeof value !== 'bigint'
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory quantity.',
        );
    }

    if (
        typeof value === 'string'
        && !/^\d+$/.test(value)
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory quantity.',
        );
    }

    const quantity = Number(value);

    const minimum = allowZero
        ? 0
        : LIMITS.MIN_QUANTITY;

    if (
        !Number.isSafeInteger(quantity)
        || quantity < minimum
        || quantity > LIMITS.MAX_QUANTITY
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Inventory quantity is outside the supported range.',
        );
    }

    return quantity;
}


function normalizeLimit(
    value,
    maximum = LIMITS.MAX_BATCH_SIZE,
) {
    if (
        !Number.isSafeInteger(value)
        || value < 1
        || value > maximum
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory query limit.',
        );
    }

    return value;
}


function normalizeText(
    value,
    maximum,
    field,
) {
    if (value === null || value === undefined) {
        return null;
    }

    if (typeof value !== 'string') {
        fail(
            ERRORS.INVALID_INPUT,
            `Invalid ${field}.`,
        );
    }

    const text = value.trim();

    if (!text) {
        return null;
    }

    if (text.length > maximum) {
        fail(
            ERRORS.INVALID_INPUT,
            `${field} exceeds the maximum length.`,
        );
    }

    return text;
}


function assertMutation(result, expected = 1) {
    if (
        !result
        || Number(result.affectedRows) !== expected
    ) {
        fail(
            ERRORS.MUTATION_FAILED,
            'An inventory mutation affected an unexpected number of records.',
        );
    }

    return result;
}


function normalizeSource(value) {
    if (!Object.values(SOURCE).includes(value)) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory movement source.',
        );
    }

    return value;
}


function normalizeReleaseReason(value) {
    if (!Object.values(RELEASE).includes(value)) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid inventory release reason.',
        );
    }

    return value;
}


function movementKey(reservationId, movementType) {
    return [
        'inventory',
        normalizeId(reservationId),
        movementType,
    ].join(':');
}


function mapReservation(row) {
    return {
        id: normalizeId(row.id),

        orderId: normalizeId(row.order_id),

        bookId: normalizeId(row.book_id),

        quantity: normalizeQuantity(row.quantity),

        status: row.status,

        expiresAt: row.expires_at,

        reservedAt: row.reserved_at,

        committedAt: row.committed_at ?? null,

        releasedAt: row.released_at ?? null,

        releaseReason: row.release_reason ?? null,
    };
}


// ==================================================
// ORDER AND BOOK LOCKING
// ==================================================

export async function lockInventoryOrder(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const id = normalizeId(orderId, 'orderId');

    const order = await transaction.queryOne(
        `
        SELECT
            id,
            order_number,
            status,
            payment_status,
            expires_at,

            CASE
                WHEN expires_at IS NOT NULL
                AND expires_at <= UTC_TIMESTAMP()
                THEN 1
                ELSE 0
            END AS is_expired

        FROM orders

        WHERE id = ?

        LIMIT 1

        FOR UPDATE
        `,
        [id],
    );

    if (!order) {
        fail(
            ERRORS.ORDER_NOT_FOUND,
            'The inventory order does not exist.',
        );
    }

    return {
        id: normalizeId(order.id),

        orderNumber: order.order_number,

        status: order.status,

        paymentStatus: order.payment_status,

        expiresAt: order.expires_at,

        isExpired: Number(order.is_expired) === 1,
    };
}


export async function lockInventoryBook(
    transaction,
    bookId,
) {
    requireTransaction(transaction);

    const id = normalizeId(bookId, 'bookId');

    const book = await transaction.queryOne(
        `
        SELECT
            id,
            title,
            status,
            stock_quantity

        FROM books

        WHERE id = ?

        LIMIT 1

        FOR UPDATE
        `,
        [id],
    );

    if (!book) {
        fail(
            ERRORS.BOOK_NOT_FOUND,
            'The inventory book does not exist.',
            { bookId: id },
        );
    }

    return {
        id: normalizeId(book.id),

        title: book.title,

        status: book.status,

        stockQuantity: normalizeQuantity(
            book.stock_quantity,
            true,
        ),
    };
}


// ==================================================
// ORDER PAYMENT PROTECTION
// ==================================================

export async function getLockedOrderPayments(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const id = normalizeId(orderId, 'orderId');

    const rows = await transaction.queryMany(
        `
        SELECT
            id,
            status

        FROM payments

        WHERE order_id = ?

        ORDER BY id ASC

        FOR UPDATE
        `,
        [id],
    );

    return rows.map((row) => ({
        id: normalizeId(row.id),

        status: row.status,
    }));
}


function assertReleasePaymentSafety(order, payments) {
    if (
        ![
            ORDER_PAYMENT.UNPAID,
            ORDER_PAYMENT.FAILED,
        ].includes(order.paymentStatus)
    ) {
        fail(
            ERRORS.PAYMENT_PROTECTED,
            'The order payment state prevents inventory release.',
        );
    }

    const safeStatuses = [
        PAYMENT.FAILED,
        PAYMENT.CANCELLED,
    ];

    const protectedPayment = payments.some(
        (payment) =>
            !safeStatuses.includes(payment.status),
    );

    if (protectedPayment) {
        fail(
            ERRORS.PAYMENT_PROTECTED,
            'A payment record prevents inventory release.',
        );
    }
}


// ==================================================
// ORDER INVENTORY REQUIREMENTS
// ==================================================

export async function getOrderInventoryRequirements(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const id = normalizeId(orderId, 'orderId');

    const rows = await transaction.queryMany(
        `
        SELECT
            id,
            book_id,
            quantity

        FROM order_items

        WHERE order_id = ?

        ORDER BY book_id ASC, id ASC

        FOR UPDATE
        `,
        [id],
    );

    if (rows.length === 0) {
        fail(
            ERRORS.ORDER_ITEMS_MISSING,
            'The order has no inventory items.',
        );
    }

    const requirements = new Map();

    for (const row of rows) {
        if (row.book_id === null) {
            fail(
                ERRORS.DATA_INCONSISTENT,
                'An order item no longer references a book.',
            );
        }

        const bookId = normalizeId(
            row.book_id,
            'bookId',
        );

        const quantity = normalizeQuantity(
            row.quantity,
        );

        const previous =
            requirements.get(bookId) ?? 0;

        requirements.set(
            bookId,
            normalizeQuantity(previous + quantity),
        );
    }

    return [...requirements.entries()]
        .map(([bookId, quantity]) => ({
            bookId,
            quantity,
        }))
        .sort((left, right) => {
            const a = BigInt(left.bookId);
            const b = BigInt(right.bookId);

            return a < b ? -1 : a > b ? 1 : 0;
        });
}


// ==================================================
// RESERVATION QUERIES
// ==================================================

export async function getOrderReservations(
    transaction,
    orderId,
) {
    requireTransaction(transaction);

    const id = normalizeId(orderId, 'orderId');

    const rows = await transaction.queryMany(
        `
        SELECT
            id,
            order_id,
            book_id,
            quantity,
            status,
            expires_at,
            reserved_at,
            committed_at,
            released_at,
            release_reason

        FROM inventory_reservations

        WHERE order_id = ?

        ORDER BY book_id ASC, id ASC

        FOR UPDATE
        `,
        [id],
    );

    return rows.map(mapReservation);
}


function assertMatchingReservations(
    requirements,
    reservations,
) {
    if (requirements.length !== reservations.length) {
        fail(
            ERRORS.RESERVATION_CONFLICT,
            'The reservation set does not match the order items.',
        );
    }

    const byBook = new Map(
        reservations.map((reservation) => [
            reservation.bookId,
            reservation,
        ]),
    );

    for (const requirement of requirements) {
        const reservation = byBook.get(
            requirement.bookId,
        );

        if (
            !reservation
            || reservation.quantity
                !== requirement.quantity
        ) {
            fail(
                ERRORS.RESERVATION_CONFLICT,
                'A reservation quantity does not match the order.',
            );
        }
    }
}


// ==================================================
// INVENTORY MOVEMENT RECORDING
// ==================================================

async function insertInventoryMovement(
    transaction,
    {
        bookId,
        orderId,
        reservationId,
        movementType,
        quantity,
        quantityDelta,
        stockBefore,
        stockAfter,
        source,
        reference = null,
        reason = null,
    },
) {
    requireTransaction(transaction);

    const idempotencyKey = movementKey(
        reservationId,
        movementType,
    );

    const before = normalizeQuantity(
        stockBefore,
        true,
    );

    const after = normalizeQuantity(
        stockAfter,
        true,
    );

    const amount = normalizeQuantity(quantity);

    if (
        !Number.isSafeInteger(quantityDelta)
        || before + quantityDelta !== after
    ) {
        fail(
            ERRORS.DATA_INCONSISTENT,
            'The inventory movement balance is invalid.',
        );
    }

    const expectedDelta = {
        [MOVEMENT.RESERVATION]: -amount,

        [MOVEMENT.RESERVATION_COMMIT]: 0,

        [MOVEMENT.RESERVATION_RELEASE]: amount,
    }[movementType];

    if (
        expectedDelta === undefined
        || quantityDelta !== expectedDelta
    ) {
        fail(
            ERRORS.INVALID_INPUT,
            'Invalid reservation movement direction.',
        );
    }

    const result = await transaction.execute(
        `
        INSERT INTO inventory_movements (
            book_id,
            order_id,
            reservation_id,
            movement_type,
            quantity,
            quantity_delta,
            stock_before,
            stock_after,
            source,
            reference,
            reason,
            idempotency_key,
            created_at
        )
        VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
            UTC_TIMESTAMP()
        )
        `,
        [
            normalizeId(bookId),

            normalizeId(orderId),

            normalizeId(reservationId),

            movementType,

            amount,

            quantityDelta,

            before,

            after,

            normalizeSource(source),

            normalizeText(
                reference,
                LIMITS.MAX_REFERENCE_LENGTH,
                'reference',
            ),

            normalizeText(
                reason,
                LIMITS.MAX_REASON_LENGTH,
                'reason',
            ),

            idempotencyKey,
        ],
    );

    assertMutation(result);
}


// ==================================================
// RESERVE ORDER INVENTORY
// ==================================================

export async function reserveOrderInventory(
    transaction,
    {
        orderId,
    },
) {
    requireTransaction(transaction);

    const order = await lockInventoryOrder(
        transaction,
        orderId,
    );

    if (
        order.status !== ORDER.PENDING_PAYMENT
        || order.paymentStatus !== ORDER_PAYMENT.UNPAID
    ) {
        fail(
            ERRORS.INVALID_ORDER_STATE,
            'The order is not eligible for stock reservation.',
        );
    }

    if (!order.expiresAt || order.isExpired) {
        fail(
            ERRORS.ORDER_EXPIRED,
            'The order has no valid reservation expiry.',
        );
    }

    const requirements =
        await getOrderInventoryRequirements(
            transaction,
            order.id,
        );

    const existing = await getOrderReservations(
        transaction,
        order.id,
    );

    if (existing.length > 0) {
        assertMatchingReservations(
            requirements,
            existing,
        );

        if (
            !existing.every(
                (item) =>
                    item.status === RESERVATION.RESERVED,
            )
        ) {
            fail(
                ERRORS.INVALID_RESERVATION_STATE,
                'Existing reservations cannot be reserved again.',
            );
        }

        return {
            orderId: order.id,
            alreadyReserved: true,
            reservations: existing,
        };
    }

    const reservations = [];

    for (const requirement of requirements) {
        const book = await lockInventoryBook(
            transaction,
            requirement.bookId,
        );

        if (book.status !== 'published') {
            fail(
                ERRORS.BOOK_UNAVAILABLE,
                'A requested book is unavailable.',
                { bookId: book.id },
            );
        }

        if (
            book.stockQuantity
            < requirement.quantity
        ) {
            fail(
                ERRORS.INSUFFICIENT_STOCK,
                'There is insufficient available stock.',
                {
                    bookId: book.id,

                    requested: requirement.quantity,

                    available: book.stockQuantity,
                },
            );
        }

        const stockAfter =
            book.stockQuantity - requirement.quantity;

        const stockResult =
            await transaction.execute(
                `
                UPDATE books

                SET
                    stock_quantity = stock_quantity - ?,
                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?

                AND stock_quantity >= ?

                AND status = 'published'
                `,
                [
                    requirement.quantity,

                    book.id,

                    requirement.quantity,
                ],
            );

        assertMutation(stockResult);

        const reservationResult =
            await transaction.execute(
                `
                INSERT INTO inventory_reservations (
                    order_id,
                    book_id,
                    quantity,
                    status,
                    expires_at,
                    reserved_at,
                    created_at,
                    updated_at
                )

                SELECT
                    id,
                    ?,
                    ?,
                    'reserved',
                    expires_at,
                    UTC_TIMESTAMP(),
                    UTC_TIMESTAMP(),
                    UTC_TIMESTAMP()

                FROM orders

                WHERE id = ?

                AND expires_at > UTC_TIMESTAMP()
                `,
                [
                    book.id,

                    requirement.quantity,

                    order.id,
                ],
            );

        assertMutation(reservationResult);

        const inserted = await transaction.queryOne(
            `
            SELECT
                id,
                order_id,
                book_id,
                quantity,
                status,
                expires_at,
                reserved_at,
                committed_at,
                released_at,
                release_reason

            FROM inventory_reservations

            WHERE order_id = ?

            AND book_id = ?

            LIMIT 1

            FOR UPDATE
            `,
            [order.id, book.id],
        );

        if (!inserted) {
            fail(
                ERRORS.DATA_INCONSISTENT,
                'The created reservation could not be retrieved.',
            );
        }

        const reservation = mapReservation(inserted);

        await insertInventoryMovement(
            transaction,
            {
                bookId: book.id,

                orderId: order.id,

                reservationId: reservation.id,

                movementType: MOVEMENT.RESERVATION,

                quantity: requirement.quantity,

                quantityDelta: -requirement.quantity,

                stockBefore: book.stockQuantity,

                stockAfter,

                source: SOURCE.CHECKOUT,

                reference: order.orderNumber,
            },
        );

        reservations.push(reservation);
    }

    return {
        orderId: order.id,

        alreadyReserved: false,

        reservations,
    };
}


// ==================================================
// COMMIT RESERVED INVENTORY
// ==================================================

export async function commitOrderInventory(
    transaction,
    {
        orderId,
    },
) {
    requireTransaction(transaction);

    const order = await lockInventoryOrder(
        transaction,
        orderId,
    );

    if (
        order.paymentStatus !== ORDER_PAYMENT.PAID
        || ![
            ORDER.PENDING_PAYMENT,
            ORDER.CONFIRMED,
            ORDER.PROCESSING,
        ].includes(order.status)
    ) {
        fail(
            ERRORS.INVALID_PAYMENT_STATE,
            'The order is not eligible for inventory commitment.',
        );
    }

    const payments = await getLockedOrderPayments(
        transaction,
        order.id,
    );

    if (
        !payments.some(
            (payment) =>
                payment.status === PAYMENT.COMPLETED,
        )
    ) {
        fail(
            ERRORS.INVALID_PAYMENT_STATE,
            'A completed payment record is required.',
        );
    }

    const reservations = await getOrderReservations(
        transaction,
        order.id,
    );

    if (reservations.length === 0) {
        fail(
            ERRORS.RESERVATION_NOT_FOUND,
            'No inventory reservations exist for the order.',
        );
    }

    const requirements =
        await getOrderInventoryRequirements(
            transaction,
            order.id,
        );

    assertMatchingReservations(
        requirements,
        reservations,
    );

    if (
        reservations.every(
            (item) =>
                item.status === RESERVATION.COMMITTED,
        )
    ) {
        return {
            orderId: order.id,

            alreadyCommitted: true,

            committed: 0,
        };
    }

    if (
        !reservations.every(
            (item) =>
                item.status === RESERVATION.RESERVED,
        )
    ) {
        fail(
            ERRORS.INVALID_RESERVATION_STATE,
            'The reservation set cannot be committed.',
        );
    }

    let committed = 0;

    for (const reservation of reservations) {
        const book = await lockInventoryBook(
            transaction,
            reservation.bookId,
        );

        const result = await transaction.execute(
            `
            UPDATE inventory_reservations

            SET
                status = 'committed',
                committed_at = UTC_TIMESTAMP(),
                updated_at = UTC_TIMESTAMP()

            WHERE id = ?

            AND status = 'reserved'
            `,
            [reservation.id],
        );

        assertMutation(result);

        await insertInventoryMovement(
            transaction,
            {
                bookId: book.id,

                orderId: order.id,

                reservationId: reservation.id,

                movementType:
                    MOVEMENT.RESERVATION_COMMIT,

                quantity: reservation.quantity,

                quantityDelta: 0,

                stockBefore: book.stockQuantity,

                stockAfter: book.stockQuantity,

                source: SOURCE.PAYMENT,

                reference: order.orderNumber,
            },
        );

        committed += 1;
    }

    return {
        orderId: order.id,

        alreadyCommitted: false,

        committed,
    };
}


// ==================================================
// RELEASE RESERVED INVENTORY
// ==================================================

export async function releaseOrderInventory(
    transaction,
    {
        orderId,

        reason,

        source = SOURCE.SYSTEM,
    },
) {
    requireTransaction(transaction);

    normalizeReleaseReason(reason);
    normalizeSource(source);

    const order = await lockInventoryOrder(
        transaction,
        orderId,
    );

    if (
        ![
            ORDER.PENDING_PAYMENT,
            ORDER.CANCELLED,
        ].includes(order.status)
    ) {
        fail(
            ERRORS.INVALID_ORDER_STATE,
            'The order is not eligible for inventory release.',
        );
    }

    if (
        reason === RELEASE.ORDER_EXPIRED
        && !order.isExpired
    ) {
        fail(
            ERRORS.ORDER_NOT_EXPIRED,
            'The order has not expired.',
        );
    }

    const payments = await getLockedOrderPayments(
        transaction,
        order.id,
    );

    assertReleasePaymentSafety(
        order,
        payments,
    );

    const reservations = await getOrderReservations(
        transaction,
        order.id,
    );

    if (reservations.length === 0) {
        return {
            orderId: order.id,

            released: 0,

            restoredQuantity: 0,

            hasReservations: false,

            alreadyReleased: false,
        };
    }

    if (
        reservations.every(
            (item) =>
                item.status === RESERVATION.RELEASED,
        )
    ) {
        return {
            orderId: order.id,

            released: 0,

            restoredQuantity: 0,

            hasReservations: true,

            alreadyReleased: true,
        };
    }

    if (
        !reservations.every(
            (item) =>
                item.status === RESERVATION.RESERVED,
        )
    ) {
        fail(
            ERRORS.INVALID_RESERVATION_STATE,
            'The reservation set cannot be released.',
        );
    }

    let released = 0;
    let restoredQuantity = 0;

    for (const reservation of reservations) {
        const book = await lockInventoryBook(
            transaction,
            reservation.bookId,
        );

        const stockAfter =
            book.stockQuantity + reservation.quantity;

        if (stockAfter > LIMITS.MAX_QUANTITY) {
            fail(
                ERRORS.STOCK_OVERFLOW,
                'Restoring inventory would exceed the supported stock range.',
                { bookId: book.id },
            );
        }

        const stockResult =
            await transaction.execute(
                `
                UPDATE books

                SET
                    stock_quantity = stock_quantity + ?,
                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?

                AND stock_quantity <= ?
                `,
                [
                    reservation.quantity,

                    book.id,

                    LIMITS.MAX_QUANTITY
                        - reservation.quantity,
                ],
            );

        assertMutation(stockResult);

        const reservationResult =
            await transaction.execute(
                `
                UPDATE inventory_reservations

                SET
                    status = 'released',

                    released_at = UTC_TIMESTAMP(),

                    release_reason = ?,

                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?

                AND status = 'reserved'
                `,
                [reason, reservation.id],
            );

        assertMutation(reservationResult);

        await insertInventoryMovement(
            transaction,
            {
                bookId: book.id,

                orderId: order.id,

                reservationId: reservation.id,

                movementType:
                    MOVEMENT.RESERVATION_RELEASE,

                quantity: reservation.quantity,

                quantityDelta: reservation.quantity,

                stockBefore: book.stockQuantity,

                stockAfter,

                source,

                reference: order.orderNumber,

                reason,
            },
        );

        released += 1;

        restoredQuantity += reservation.quantity;
    }

    return {
        orderId: order.id,

        released,

        restoredQuantity,

        hasReservations: true,

        alreadyReleased: false,
    };
}


// ==================================================
// EXPIRED INVENTORY ORDER CANDIDATES
// ==================================================

export async function listExpiredInventoryOrders({
    limit = LIMITS.DEFAULT_BATCH_SIZE,
} = {}) {
    const batchSize = normalizeLimit(limit);

    const rows = await queryMany(
        `
        SELECT
            o.id,
            o.order_number,
            o.expires_at

        FROM orders AS o

        WHERE o.status = 'pending_payment'

        AND o.payment_status IN (
            'unpaid',
            'failed'
        )

        AND o.expires_at IS NOT NULL

        AND o.expires_at <= UTC_TIMESTAMP()

        AND EXISTS (
            SELECT 1

            FROM inventory_reservations AS r

            WHERE r.order_id = o.id

            AND r.status = 'reserved'

            AND r.expires_at <= UTC_TIMESTAMP()
        )

        AND NOT EXISTS (
            SELECT 1

            FROM payments AS p

            WHERE p.order_id = o.id

            AND p.status NOT IN (
                'failed',
                'cancelled'
            )
        )

        ORDER BY o.expires_at ASC, o.id ASC

        LIMIT ?
        `,
        [batchSize],
    );

    return rows.map((row) => ({
        orderId: normalizeId(row.id),

        orderNumber: row.order_number,

        expiresAt: row.expires_at,
    }));
}


// ==================================================
// INVENTORY MOVEMENT HISTORY
// ==================================================

export async function listInventoryMovements({
    bookId = null,

    orderId = null,

    movementType = null,

    beforeId = null,

    limit = LIMITS.DEFAULT_PAGE_SIZE,
} = {}) {
    const pageSize = normalizeLimit(
        limit,
        LIMITS.MAX_PAGE_SIZE,
    );

    const conditions = [];
    const parameters = [];

    if (bookId !== null) {
        conditions.push('m.book_id = ?');

        parameters.push(
            normalizeId(bookId, 'bookId'),
        );
    }

    if (orderId !== null) {
        conditions.push('m.order_id = ?');

        parameters.push(
            normalizeId(orderId, 'orderId'),
        );
    }

    if (movementType !== null) {
        if (
            !Object.values(MOVEMENT)
                .includes(movementType)
        ) {
            fail(
                ERRORS.INVALID_INPUT,
                'Invalid inventory movement type.',
            );
        }

        conditions.push('m.movement_type = ?');
        parameters.push(movementType);
    }

    if (beforeId !== null) {
        conditions.push('m.id < ?');

        parameters.push(
            normalizeId(beforeId, 'beforeId'),
        );
    }

    const where = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    parameters.push(pageSize + 1);

    const rows = await queryMany(
        `
        SELECT
            m.id,
            m.book_id,
            m.order_id,
            m.reservation_id,
            m.movement_type,
            m.quantity,
            m.quantity_delta,
            m.stock_before,
            m.stock_after,
            m.source,
            m.reference,
            m.reason,
            m.created_at

        FROM inventory_movements AS m

        ${where}

        ORDER BY m.id DESC

        LIMIT ?
        `,
        parameters,
    );

    const hasMore = rows.length > pageSize;

    const items = rows
        .slice(0, pageSize)
        .map((row) => ({
            id: normalizeId(row.id),

            bookId: normalizeId(row.book_id),

            orderId: row.order_id === null
                ? null
                : normalizeId(row.order_id),

            reservationId:
                row.reservation_id === null
                    ? null
                    : normalizeId(row.reservation_id),

            movementType: row.movement_type,

            quantity: Number(row.quantity),

            quantityDelta: Number(row.quantity_delta),

            stockBefore: Number(row.stock_before),

            stockAfter: Number(row.stock_after),

            source: row.source,

            reference: row.reference,

            reason: row.reason,

            createdAt: row.created_at,
        }));

    return {
        items,

        hasMore,

        nextCursor:
            hasMore && items.length > 0
                ? items[items.length - 1].id
                : null,
    };
}


// ==================================================
// BOOK INVENTORY SUMMARY
// ==================================================

export async function getBookInventorySummary(bookId) {
    const id = normalizeId(bookId, 'bookId');

    const row = await queryOne(
        `
        SELECT
            b.id,
            b.title,
            b.status,
            b.stock_quantity,

            COALESCE(
                (
                    SELECT SUM(r.quantity)

                    FROM inventory_reservations AS r

                    WHERE r.book_id = b.id

                    AND r.status = 'reserved'
                ),
                0
            ) AS reserved_quantity

        FROM books AS b

        WHERE b.id = ?

        LIMIT 1
        `,
        [id],
    );

    if (!row) {
        return null;
    }

    const availableQuantity = normalizeQuantity(
        row.stock_quantity,
        true,
    );

    const reservedQuantity = BigInt(
        String(row.reserved_quantity),
    );

    return {
        bookId: normalizeId(row.id),

        title: row.title,

        status: row.status,

        availableQuantity,

        reservedQuantity:
            reservedQuantity.toString(),

        totalTrackedQuantity:
            (
                BigInt(availableQuantity)
                + reservedQuantity
            ).toString(),

        inStock: availableQuantity > 0,
    };
}


// ==================================================
// RESERVATION READ MODEL
// ==================================================

export async function listOrderInventoryReservations(
    orderId,
) {
    const id = normalizeId(orderId, 'orderId');

    const rows = await queryMany(
        `
        SELECT
            id,
            order_id,
            book_id,
            quantity,
            status,
            expires_at,
            reserved_at,
            committed_at,
            released_at,
            release_reason

        FROM inventory_reservations

        WHERE order_id = ?

        ORDER BY book_id ASC, id ASC
        `,
        [id],
    );

    return rows.map(mapReservation);
}
