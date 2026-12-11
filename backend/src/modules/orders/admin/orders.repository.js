import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

import {
    ORDER_STATUSES,
    ORDER_SORT_OPTIONS,
    mapOrder,
    mapOrderItem,
    mapOrderPayment,
    summarizeOrderPayments,
    evaluateOrderCancellation,
    evaluateOrderSnapshotConsistency,
} from '../orders.repository.js';

import {
    listOrderInventoryReservations,
} from '../../inventory/inventory.repository.js';

const ORDER_COLUMNS = `
    o.id,
    o.order_number,
    o.customer_id,
    o.cart_id,
    o.delivery_method_id,
    o.coupon_id,
    o.customer_name,
    o.customer_email,
    o.customer_phone,
    o.delivery_address,
    o.delivery_city,
    o.delivery_county,
    o.delivery_country,
    o.delivery_notes,
    o.subtotal,
    o.discount_amount,
    o.delivery_amount,
    o.total_amount,
    o.currency,
    o.status,
    o.payment_status,
    o.tracking_number,
    o.tracking_url,
    o.customer_notes,
    o.expires_at,
    o.created_at,
    o.updated_at
`;

const PAYMENT_COLUMNS = `
    p.id,
    p.payment_reference,
    p.order_id,
    p.method,
    p.amount,
    p.currency,
    p.status,
    p.is_test,
    p.completed_at,
    p.created_at,
    p.updated_at
`;

function notFound() {
    return new ApiError(
        404,
        'Order not found.',
        { code: 'ORDER_NOT_FOUND' },
    );
}

function escapeLike(value) {
    return value
        .replaceAll('!', '!!')
        .replaceAll('%', '!%')
        .replaceAll('_', '!_');
}

async function readOrder(executor, orderId) {
    const row = await executor.queryOne(
        `
        SELECT ${ORDER_COLUMNS}

        FROM orders o

        WHERE o.id = ?

        LIMIT 1
        `,
        [orderId],
    );

    if (!row) {
        throw notFound();
    }

    return mapOrder(row);
}

async function readPayments(executor, orderId) {
    const rows = await executor.queryMany(
        `
        SELECT ${PAYMENT_COLUMNS}

        FROM payments p

        WHERE p.order_id = ?
        AND p.program_registration_id IS NULL

        ORDER BY p.created_at DESC, p.id DESC
        `,
        [orderId],
    );

    return rows.map(mapOrderPayment);
}

export async function getAdminOrdersOverview() {
    const rows = await queryMany(
        `
        SELECT
            status,
            COUNT(*) AS total

        FROM orders

        GROUP BY status
        `,
    );

    const statusCounts = Object.fromEntries(
        Object.values(ORDER_STATUSES)
            .map((status) => [status, 0]),
    );

    for (const row of rows) {
        if (Object.hasOwn(statusCounts, row.status)) {
            statusCounts[row.status] = Number(row.total);
        }
    }

    const paymentRows = await queryMany(
        `
        SELECT
            payment_status AS paymentStatus,
            COUNT(*) AS total

        FROM orders

        GROUP BY payment_status
        `,
    );

    return {
        totalOrders: Object.values(statusCounts)
            .reduce((total, count) => total + count, 0),

        statusCounts,

        paymentStatusCounts: Object.fromEntries(
            paymentRows.map((row) => [
                row.paymentStatus,
                Number(row.total),
            ]),
        ),

        awaitingProcessing: statusCounts.confirmed,

        awaitingDispatch: statusCounts.processing,

        inTransit: statusCounts.shipped,

        completed: statusCounts.delivered,

        paymentVerificationAvailable: false,
    };
}

export async function listAdminOrders(options) {
    const conditions = ['1 = 1'];
    const parameters = [];

    if (options.search) {
        const pattern = `%${escapeLike(options.search)}%`;

        conditions.push(`
            (
                o.order_number LIKE ? ESCAPE '!'
                OR o.customer_name LIKE ? ESCAPE '!'
                OR o.customer_email LIKE ? ESCAPE '!'
                OR o.customer_phone LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            pattern,
            pattern,
            pattern,
            pattern,
        );
    }

    if (options.status !== null) {
        conditions.push('o.status = ?');
        parameters.push(options.status);
    }

    if (options.paymentStatus !== null) {
        conditions.push('o.payment_status = ?');
        parameters.push(options.paymentStatus);
    }

    if (options.customerId !== null) {
        conditions.push('o.customer_id = ?');
        parameters.push(options.customerId);
    }

    if (options.createdFrom !== null) {
        conditions.push('o.created_at >= ?');
        parameters.push(options.createdFrom);
    }

    if (options.createdTo !== null) {
        conditions.push(
            'o.created_at < DATE_ADD(?, INTERVAL 1 DAY)',
        );

        parameters.push(options.createdTo);
    }

    const where = conditions.join(' AND ');

    if (!Object.hasOwn(ORDER_SORT_OPTIONS, options.sort)) {
        throw new ApiError(400, 'Invalid order sorting.', {
            code: 'INVALID_ORDER_SORT',
        });
    }

    return withTransaction(
        async (transaction) => {
            const count = await transaction.queryOne(
                `
                SELECT COUNT(*) AS total

                FROM orders o

                WHERE ${where}
                `,
                parameters,
            );

            const rows = await transaction.queryMany(
                `
                SELECT
                    ${ORDER_COLUMNS},

                    (
                        SELECT COALESCE(SUM(oi.quantity), 0)

                        FROM order_items oi

                        WHERE oi.order_id = o.id
                    ) AS item_count

                FROM orders o

                WHERE ${where}

                ORDER BY ${ORDER_SORT_OPTIONS[options.sort]}

                LIMIT ? OFFSET ?
                `,
                [
                    ...parameters,
                    options.limit,
                    options.offset,
                ],
            );

            const total = Number(count.total);

            const items = rows.map((row) => {
                const order = mapOrder(row);

                return {
                    id: order.id,
                    orderNumber: order.orderNumber,
                    customerId: order.customerId,
                    customer: order.customer,
                    status: order.status,
                    paymentStatus: order.paymentStatus,
                    totalAmount: order.totalAmount,
                    currency: order.currency,
                    itemCount: String(row.item_count),
                    trackingNumber: order.trackingNumber,
                    createdAt: order.createdAt,
                    updatedAt: order.updatedAt,
                    isGuest: order.isGuest,
                };
            });

            return {
                items,

                pagination: {
                    page: options.page,
                    limit: options.limit,
                    total,
                    totalPages: Math.ceil(
                        total / options.limit,
                    ),
                    hasMore:
                        options.offset + items.length < total,
                },
            };
        },

        { isolationLevel: 'REPEATABLE READ' },
    );
}

export async function getAdminOrderDetails(orderId) {
    return withTransaction(
        async (transaction) => {
            const order = await readOrder(
                transaction,
                orderId,
            );

            const itemRows = await transaction.queryMany(
                `
                SELECT
                    id,
                    order_id,
                    book_id,
                    book_title,
                    book_author,
                    book_image,
                    quantity,
                    unit_price,
                    total_price,
                    created_at

                FROM order_items

                WHERE order_id = ?

                ORDER BY id ASC
                `,
                [orderId],
            );

            const items = itemRows.map(mapOrderItem);

            const payments = await readPayments(
                transaction,
                orderId,
            );

            const deliveryMethod =
                order.deliveryMethodId === null
                    ? null
                    : await transaction.queryOne(
                        `
                        SELECT
                            CAST(id AS CHAR) AS id,
                            name,
                            code,
                            estimated_delivery AS estimatedDelivery,
                            is_pickup AS isPickup,
                            is_active AS isActive

                        FROM delivery_methods

                        WHERE id = ?

                        LIMIT 1
                        `,
                        [order.deliveryMethodId],
                    );

            return {
                ...order,

                items,

                itemCount: items.reduce(
                    (total, item) =>
                        total + BigInt(item.quantity),
                    0n,
                ).toString(),

                payments,

                paymentSummary: summarizeOrderPayments(
                    order,
                    payments,
                ),

                deliveryMethod: deliveryMethod
                    ? {
                        ...deliveryMethod,
                        isPickup: Number(
                            deliveryMethod.isPickup,
                        ) === 1,
                        isActive: Number(
                            deliveryMethod.isActive,
                        ) === 1,
                        historicalSnapshot: false,
                        currentMetadata: true,
                    }
                    : null,

                cancellation: evaluateOrderCancellation(
                    order,
                    payments,
                ),

                snapshotConsistency:
                    evaluateOrderSnapshotConsistency(
                        order,
                        items,
                    ),

                administrativeActions: {
                    process: false,
                    fulfil: false,
                    deliver: false,
                    cancel: false,
                    refund: false,
                    blockers: [
                        'PAYMENT_SETTLEMENT_VERIFICATION_REQUIRED',
                        'ORDER_LIFECYCLE_INTEGRATION_REQUIRED',
                        'ORDER_STATUS_AUDIT_REQUIRED',
                    ],
                },
            };
        },

        { isolationLevel: 'REPEATABLE READ' },
    );
}

export async function getAdminOrderPayments(orderId) {
    return withTransaction(
        async (transaction) => {
            const order = await readOrder(
                transaction,
                orderId,
            );

            const payments = await readPayments(
                transaction,
                orderId,
            );

            return {
                orderId,
                payments,
                summary: summarizeOrderPayments(
                    order,
                    payments,
                ),
            };
        },

        { isolationLevel: 'REPEATABLE READ' },
    );
}

export async function getAdminOrderInventory(orderId) {
    await readOrder({ queryOne }, orderId);

    const reservations =
        await listOrderInventoryReservations(orderId);

    return {
        orderId,
        reservations,
        reservationReleaseAvailable: false,
    };
}
