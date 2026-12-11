import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

import {
    mapDeliveryMethod,
} from '../delivery.repository.js';

const columns = `
    id,
    name,
    code,
    description,
    price,
    currency,
    estimated_delivery,
    is_pickup,
    is_active,
    sort_order,
    created_at,
    updated_at
`;

function notFound() {
    return ApiError.notFound(
        'Delivery method not found.',
        'ADMIN_DELIVERY_METHOD_NOT_FOUND',
    );
}

async function lockMethod(transaction, id) {
    const row = await transaction.queryOne(
        `
            SELECT ${columns}
            FROM delivery_methods
            WHERE id = ?
            FOR UPDATE
        `,
        [id],
    );

    if (!row) {
        throw notFound();
    }

    return row;
}

async function readMethod(transaction, id) {
    const row = await transaction.queryOne(
        `
            SELECT ${columns}
            FROM delivery_methods
            WHERE id = ?
        `,
        [id],
    );

    if (!row) {
        throw notFound();
    }

    return mapDeliveryMethod(row);
}

export async function getAdminDeliveryOverview() {
    const row = await queryOne(
        `
            SELECT
                COUNT(*) AS total,
                COALESCE(SUM(is_active = TRUE), 0) AS active,
                COALESCE(SUM(is_active = FALSE), 0) AS inactive,
                COALESCE(SUM(is_pickup = TRUE), 0) AS pickup,
                COALESCE(SUM(is_pickup = FALSE), 0) AS delivery
            FROM delivery_methods
        `,
    );

    return {
        total: Number(row.total),
        active: Number(row.active),
        inactive: Number(row.inactive),
        pickup: Number(row.pickup),
        delivery: Number(row.delivery),
    };
}

export async function listAdminDeliveryMethods() {
    const rows = await queryMany(
        `
            SELECT ${columns}
            FROM delivery_methods
            ORDER BY sort_order ASC, id ASC
        `,
    );

    return {
        items: rows.map(mapDeliveryMethod),
    };
}

export async function findAdminDeliveryMethod(id) {
    const row = await queryOne(
        `
            SELECT ${columns}
            FROM delivery_methods
            WHERE id = ?
        `,
        [id],
    );

    if (!row) {
        throw notFound();
    }

    return mapDeliveryMethod(row);
}

export async function createAdminDeliveryMethod(input) {
    return withTransaction(async (transaction) => {
        await transaction.execute(
            `
                INSERT INTO delivery_methods (
                    name,
                    code,
                    description,
                    price,
                    currency,
                    estimated_delivery,
                    is_pickup,
                    is_active,
                    sort_order
                )
                VALUES (?, ?, ?, ?, 'KES', ?, ?, FALSE, ?)
            `,
            [
                input.name,
                input.code,
                input.description,
                input.price,
                input.estimatedDelivery,
                input.isPickup,
                input.sortOrder,
            ],
        );

        const inserted = await transaction.queryOne(
            'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id',
        );

        return readMethod(transaction, inserted.id);
    });
}

export async function updateAdminDeliveryMethod(id, changes) {
    return withTransaction(async (transaction) => {
        await lockMethod(transaction, id);

        const editableColumns = {
            name: 'name',
            description: 'description',
            price: 'price',
            estimatedDelivery: 'estimated_delivery',
            sortOrder: 'sort_order',
        };

        const assignments = [];
        const values = [];

        for (
            const [key, column]
            of Object.entries(editableColumns)
        ) {
            if (Object.hasOwn(changes, key)) {
                assignments.push(`${column} = ?`);
                values.push(changes[key]);
            }
        }

        if (assignments.length > 0) {
            values.push(id);

            await transaction.execute(
                `
                    UPDATE delivery_methods
                    SET ${assignments.join(', ')}
                    WHERE id = ?
                `,
                values,
            );
        }

        return readMethod(transaction, id);
    });
}

export async function changeAdminDeliveryStatus(id, isActive) {
    return withTransaction(async (transaction) => {
        await lockMethod(transaction, id);

        await transaction.execute(
            `
                UPDATE delivery_methods
                SET is_active = ?
                WHERE id = ?
            `,
            [isActive, id],
        );

        return readMethod(transaction, id);
    });
}
