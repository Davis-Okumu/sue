import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

import {
    lockInventoryBook,
    getBookInventorySummary,
    listInventoryMovements,
} from '../inventory.repository.js';

import {
    INVENTORY_LIMITS,
} from '../inventory.constants.js';

const SORT = Object.freeze({
    title_asc: 'b.title ASC, b.id ASC',
    title_desc: 'b.title DESC, b.id DESC',
    stock_asc: 'b.stock_quantity ASC, b.id ASC',
    stock_desc: 'b.stock_quantity DESC, b.id DESC',
    updated: 'b.updated_at DESC, b.id DESC',
});

const RESERVED_JOIN = `
    LEFT JOIN (
        SELECT
            book_id,
            SUM(quantity) AS reserved_quantity
        FROM inventory_reservations
        WHERE status = 'reserved'
        GROUP BY book_id
    ) r ON r.book_id = b.id
`;

function conflict(message, code) {
    throw new ApiError(409, message, { code });
}

function assertMutation(result) {
    if (Number(result?.affectedRows) !== 1) {
        throw new ApiError(
            500,
            'Inventory update failed.',
            { code: 'ADMIN_INVENTORY_MUTATION_FAILED' },
        );
    }
}

function searchPattern(value) {
    return `%${value
        .replaceAll('!', '!!')
        .replaceAll('%', '!%')
        .replaceAll('_', '!_')}%`;
}

function mapInventory(row, threshold) {
    const availableQuantity = Number(row.availableQuantity);
    const reservedQuantity = BigInt(String(row.reservedQuantity));

    return {
        ...row,

        id: String(row.id),

        availableQuantity,

        reservedQuantity: reservedQuantity.toString(),

        totalTrackedQuantity: (
            BigInt(availableQuantity) + reservedQuantity
        ).toString(),

        availability: availableQuantity === 0
            ? 'out_of_stock'
            : availableQuantity <= threshold
                ? 'low_stock'
                : 'in_stock',
    };
}

export async function getAdminInventoryOverview({
    lowStockThreshold,
}) {
    const row = await queryOne(
        `
        SELECT
            COUNT(*) AS totalBooks,

            COALESCE(SUM(b.stock_quantity), 0)
                AS availableQuantity,

            COALESCE(SUM(r.reserved_quantity), 0)
                AS reservedQuantity,

            COALESCE(SUM(
                b.status = 'published'
                AND b.stock_quantity = 0
            ), 0) AS outOfStockBooks,

            COALESCE(SUM(
                b.status = 'published'
                AND b.stock_quantity BETWEEN 1 AND ?
            ), 0) AS lowStockBooks,

            COALESCE(SUM(
                b.status = 'published'
                AND b.stock_quantity > 0
            ), 0) AS inStockBooks

        FROM books b

        ${RESERVED_JOIN}
        `,
        [lowStockThreshold],
    );

    const available = BigInt(String(row.availableQuantity));
    const reserved = BigInt(String(row.reservedQuantity));

    return {
        totalBooks: Number(row.totalBooks),

        availableQuantity: available.toString(),

        reservedQuantity: reserved.toString(),

        totalTrackedQuantity: (available + reserved).toString(),

        outOfStockBooks: Number(row.outOfStockBooks),

        lowStockBooks: Number(row.lowStockBooks),

        inStockBooks: Number(row.inStockBooks),

        lowStockThreshold,
    };
}

export async function listAdminInventory(options) {
    const conditions = ['1 = 1'];
    const parameters = [];

    if (options.search) {
        const pattern = searchPattern(options.search);

        conditions.push(`
            (
                b.title LIKE ? ESCAPE '!'
                OR b.author LIKE ? ESCAPE '!'
                OR b.isbn LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(pattern, pattern, pattern);
    }

    if (options.categoryId !== null) {
        conditions.push('b.category_id = ?');
        parameters.push(options.categoryId);
    }

    if (options.status !== null) {
        conditions.push('b.status = ?');
        parameters.push(options.status);
    }

    if (options.availability === 'out_of_stock') {
        conditions.push('b.stock_quantity = 0');
    }

    if (options.availability === 'in_stock') {
        conditions.push('b.stock_quantity > 0');
    }

    if (options.availability === 'low_stock') {
        conditions.push('b.stock_quantity BETWEEN 1 AND ?');
        parameters.push(options.lowStockThreshold);
    }

    const where = conditions.join(' AND ');

    const offset = (options.page - 1) * options.limit;

    const count = await queryOne(
        `
        SELECT COUNT(*) AS total
        FROM books b
        WHERE ${where}
        `,
        parameters,
    );

    const rows = await queryMany(
        `
        SELECT
            CAST(b.id AS CHAR) AS id,
            b.title,
            b.author,
            b.isbn,
            b.status,
            b.cover_image AS coverImage,

            CAST(b.category_id AS CHAR) AS categoryId,
            c.name AS categoryName,

            b.stock_quantity AS availableQuantity,

            COALESCE(r.reserved_quantity, 0)
                AS reservedQuantity,

            b.updated_at AS updatedAt

        FROM books b

        LEFT JOIN book_categories c
            ON c.id = b.category_id

        ${RESERVED_JOIN}

        WHERE ${where}

        ORDER BY ${SORT[options.sort]}

        LIMIT ? OFFSET ?
        `,
        [...parameters, options.limit, offset],
    );

    const total = Number(count.total);

    return {
        items: rows.map((row) =>
            mapInventory(row, options.lowStockThreshold),
        ),

        pagination: {
            page: options.page,
            limit: options.limit,
            total,
            totalPages: Math.ceil(total / options.limit),
            hasMore: offset + rows.length < total,
        },

        lowStockThreshold: options.lowStockThreshold,
    };
}

export async function findAdminBookInventory(bookId) {
    return getBookInventorySummary(bookId);
}

export async function listAdminInventoryMovements(options) {
    return listInventoryMovements(options);
}

export async function listAdminInventoryReservations(options) {
    const conditions = ['1 = 1'];
    const parameters = [];

    if (options.bookId !== null) {
        conditions.push('r.book_id = ?');
        parameters.push(options.bookId);
    }

    if (options.orderId !== null) {
        conditions.push('r.order_id = ?');
        parameters.push(options.orderId);
    }

    if (options.status !== null) {
        conditions.push('r.status = ?');
        parameters.push(options.status);
    }

    if (options.beforeId !== null) {
        conditions.push('r.id < ?');
        parameters.push(options.beforeId);
    }

    const rows = await queryMany(
        `
        SELECT
            CAST(r.id AS CHAR) AS id,
            CAST(r.book_id AS CHAR) AS bookId,
            CAST(r.order_id AS CHAR) AS orderId,

            b.title AS bookTitle,
            o.order_number AS orderNumber,

            r.quantity,
            r.status,
            r.expires_at AS expiresAt,
            r.reserved_at AS reservedAt,
            r.committed_at AS committedAt,
            r.released_at AS releasedAt,
            r.release_reason AS releaseReason

        FROM inventory_reservations r

        INNER JOIN books b
            ON b.id = r.book_id

        INNER JOIN orders o
            ON o.id = r.order_id

        WHERE ${conditions.join(' AND ')}

        ORDER BY r.id DESC

        LIMIT ?
        `,
        [...parameters, options.limit + 1],
    );

    const hasMore = rows.length > options.limit;

    const items = rows.slice(0, options.limit).map((row) => ({
        ...row,
        quantity: Number(row.quantity),
    }));

    return {
        items,
        hasMore,
        nextCursor: hasMore ? items.at(-1).id : null,
    };
}

function mapMovement(row, replayed) {
    return {
        movementId: String(row.id),
        bookId: String(row.book_id),
        movementType: row.movement_type,
        quantity: Number(row.quantity),
        quantityDelta: Number(row.quantity_delta),
        stockBefore: Number(row.stock_before),
        stockAfter: Number(row.stock_after),
        reason: row.reason,
        reference: row.reference,
        createdAt: row.created_at,
        replayed,
    };
}

async function findMovement(transaction, key) {
    return transaction.queryOne(
        `
        SELECT
            id,
            book_id,
            movement_type,
            quantity,
            quantity_delta,
            stock_before,
            stock_after,
            source,
            reference,
            reason,
            created_at

        FROM inventory_movements

        WHERE idempotency_key = ?

        LIMIT 1
        `,
        [key],
    );
}

function verifyReplay(existing, input, reference) {
    if (
        String(existing.book_id) !== input.bookId
        || existing.movement_type !== input.movementType
        || Number(existing.quantity_delta) !== input.quantityDelta
        || Number(existing.quantity) !== input.quantity
        || existing.reason !== input.reason
        || existing.reference !== reference
        || existing.source !== 'administrator'
    ) {
        conflict(
            'The idempotency key has already been used for a different operation.',
            'ADMIN_INVENTORY_IDEMPOTENCY_CONFLICT',
        );
    }

    return mapMovement(existing, true);
}

export async function applyAdminStockMovement(input) {
    const reference = `admin:${input.adminId}`;

    const key = [
        'admin-stock',
        input.adminId,
        input.idempotencyKey,
    ].join(':');

    return withTransaction(
        async (transaction) => {
            // Use the same book row lock as checkout inventory.
            const book = await lockInventoryBook(
                transaction,
                input.bookId,
            );

            const existing = await findMovement(
                transaction,
                key,
            );

            if (existing) {
                return verifyReplay(existing, input, reference);
            }

            const stockBefore = book.stockQuantity;

            const stockAfter =
                stockBefore + input.quantityDelta;

            if (stockAfter < 0) {
                conflict(
                    'The adjustment exceeds available stock.',
                    'ADMIN_INVENTORY_INSUFFICIENT_STOCK',
                );
            }

            if (
                !Number.isSafeInteger(stockAfter)
                || stockAfter > INVENTORY_LIMITS.MAX_QUANTITY
            ) {
                conflict(
                    'The resulting stock exceeds the supported range.',
                    'ADMIN_INVENTORY_STOCK_OVERFLOW',
                );
            }

            // Preserve capacity for currently reserved stock
            // to be restored if an order is cancelled.
            if (input.quantityDelta > 0) {
                const reservation = await transaction.queryOne(
                    `
                    SELECT COALESCE(SUM(quantity), 0) AS total

                    FROM inventory_reservations

                    WHERE book_id = ?
                    AND status = 'reserved'
                    `,
                    [book.id],
                );

                const trackedQuantity =
                    BigInt(stockAfter)
                    + BigInt(String(reservation.total));

                if (
                    trackedQuantity
                    > BigInt(INVENTORY_LIMITS.MAX_QUANTITY)
                ) {
                    conflict(
                        'Stock exceeds the supported range including reservations.',
                        'ADMIN_INVENTORY_STOCK_OVERFLOW',
                    );
                }
            }

            const updated = await transaction.execute(
                `
                UPDATE books

                SET
                    stock_quantity = ?,
                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?
                AND stock_quantity = ?
                `,
                [stockAfter, book.id, stockBefore],
            );

            assertMutation(updated);

            const inserted = await transaction.execute(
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
                    ?, NULL, NULL, ?, ?, ?, ?, ?,
                    'administrator', ?, ?, ?, UTC_TIMESTAMP()
                )
                `,
                [
                    book.id,
                    input.movementType,
                    input.quantity,
                    input.quantityDelta,
                    stockBefore,
                    stockAfter,
                    reference,
                    input.reason,
                    key,
                ],
            );

            assertMutation(inserted);

            const movement = await findMovement(
                transaction,
                key,
            );

            if (!movement) {
                throw new ApiError(
                    500,
                    'The stock movement could not be retrieved.',
                    { code: 'ADMIN_INVENTORY_MOVEMENT_MISSING' },
                );
            }

            return mapMovement(movement, false);
        },

        { isolationLevel: 'READ COMMITTED' },
    );
}
