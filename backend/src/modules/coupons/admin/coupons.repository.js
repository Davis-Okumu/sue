import {
    queryOne,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

const STATUS_EXPRESSION = `
    CASE
        WHEN c.is_active = 0 THEN 'inactive'
        WHEN c.expires_at IS NOT NULL
            AND c.expires_at <= UTC_TIMESTAMP()
            THEN 'expired'
        WHEN c.starts_at IS NOT NULL
            AND c.starts_at > UTC_TIMESTAMP()
            THEN 'scheduled'
        WHEN c.usage_limit IS NOT NULL
            AND c.used_count >= c.usage_limit
            THEN 'exhausted'
        ELSE 'active'
    END
`;

const SELECT_FIELDS = `
    c.id,
    c.code,
    c.description,
    c.discount_type,
    c.discount_value,
    c.minimum_order_amount,
    c.usage_limit,
    c.used_count,
    c.starts_at,
    c.expires_at,
    c.is_active,
    c.created_at,
    c.updated_at,
    ${STATUS_EXPRESSION} AS effective_status
`;

const SORTS = Object.freeze({
    newest: 'c.created_at DESC, c.id DESC',
    oldest: 'c.created_at ASC, c.id ASC',
    code_asc: 'c.code ASC, c.id ASC',
    most_used: 'c.used_count DESC, c.id DESC',
    expiry: 'c.expires_at IS NULL, c.expires_at ASC, c.id ASC',
});

const UPDATE_FIELDS = Object.freeze({
    code: 'code',
    description: 'description',
    discountType: 'discount_type',
    discountValue: 'discount_value',
    minimumOrderAmount: 'minimum_order_amount',
    usageLimit: 'usage_limit',
    startsAt: 'starts_at',
    expiresAt: 'expires_at',
    isActive: 'is_active',
});

function toCount(value) {
    const result = Number(value ?? 0);

    if (!Number.isSafeInteger(result) || result < 0) {
        throw new ApiError(
            500,
            'Invalid database count.',
            { code: 'ADMIN_COUPON_DATA_INVALID' },
        );
    }

    return result;
}

function mapCoupon(row) {
    if (!row) {
        return null;
    }

    const usedCount = toCount(row.used_count);

    const usageLimit = row.usage_limit === null
        ? null
        : toCount(row.usage_limit);

    return {
        id: String(row.id),
        code: row.code,
        description: row.description,
        discountType: row.discount_type,
        discountValue: String(row.discount_value),
        minimumOrderAmount: String(row.minimum_order_amount),
        usageLimit,
        usedCount,

        remainingUses: usageLimit === null
            ? null
            : Math.max(0, usageLimit - usedCount),

        startsAt: row.starts_at,
        expiresAt: row.expires_at,
        isActive: Number(row.is_active) === 1,
        effectiveStatus: row.effective_status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

function pagination(query, total) {
    return {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
    };
}

function escapeLike(value) {
    return value.replace(/[!%_]/g, (part) => `!${part}`);
}

function buildFilters(query) {
    const conditions = [];
    const parameters = [];

    if (query.search) {
        const search = `%${escapeLike(query.search)}%`;

        conditions.push(`
            (
                c.code LIKE ? ESCAPE '!'
                OR c.description LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(search, search);
    }

    if (query.discountType) {
        conditions.push('c.discount_type = ?');
        parameters.push(query.discountType);
    }

    if (query.status !== 'all') {
        conditions.push(`(${STATUS_EXPRESSION}) = ?`);
        parameters.push(query.status);
    }

    return {
        where: conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '',
        parameters,
    };
}

export async function getCouponOverview() {
    return withTransaction(async (tx) => {
        const rows = await tx.queryMany(`
            SELECT
                ${STATUS_EXPRESSION} AS effective_status,
                COUNT(*) AS total
            FROM coupons c
            GROUP BY effective_status
        `);

        const usage = await tx.queryOne(`
            SELECT
                COALESCE(SUM(used_count), 0) AS total_uses
            FROM coupons
        `);

        const orderStats = await tx.queryOne(`
            SELECT COUNT(*) AS associated_orders
            FROM orders
            WHERE coupon_id IS NOT NULL
        `);

        const statuses = {
            active: 0,
            inactive: 0,
            scheduled: 0,
            expired: 0,
            exhausted: 0,
        };

        for (const row of rows) {
            statuses[row.effective_status] = toCount(row.total);
        }

        return {
            total: Object.values(statuses).reduce(
                (sum, value) => sum + value,
                0,
            ),
            statuses,
            totalUses: String(usage.total_uses),
            associatedOrders: toCount(
                orderStats.associated_orders,
            ),
            usageMeaning: 'Recorded checkout redemptions',
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}

export async function listCoupons(query) {
    const { where, parameters } = buildFilters(query);

    const orderBy = SORTS[query.sort];
    const offset = (query.page - 1) * query.limit;

    return withTransaction(async (tx) => {
        const count = await tx.queryOne(`
            SELECT COUNT(*) AS total
            FROM coupons c
            ${where}
        `, parameters);

        const rows = await tx.queryMany(`
            SELECT ${SELECT_FIELDS}
            FROM coupons c
            ${where}
            ORDER BY ${orderBy}
            LIMIT ? OFFSET ?
        `, [
            ...parameters,
            query.limit,
            offset,
        ]);

        return {
            items: rows.map(mapCoupon),
            pagination: pagination(
                query,
                toCount(count.total),
            ),
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}

export async function findCouponById(id) {
    return mapCoupon(await queryOne(`
        SELECT ${SELECT_FIELDS}
        FROM coupons c
        WHERE c.id = ?
    `, [id]));
}

async function lockCoupon(tx, id) {
    const row = await tx.queryOne(`
        SELECT ${SELECT_FIELDS}
        FROM coupons c
        WHERE c.id = ?
        FOR UPDATE
    `, [id]);

    if (!row) {
        throw new ApiError(
            404,
            'Coupon not found.',
            { code: 'ADMIN_COUPON_NOT_FOUND' },
        );
    }

    return mapCoupon(row);
}

async function readCoupon(tx, id) {
    return mapCoupon(await tx.queryOne(`
        SELECT ${SELECT_FIELDS}
        FROM coupons c
        WHERE c.id = ?
    `, [id]));
}

async function getReferences(tx, coupon) {
    const order = await tx.queryOne(`
        SELECT id
        FROM orders
        WHERE coupon_id = ?
        LIMIT 1
    `, [coupon.id]);

    const cart = await tx.queryOne(`
        SELECT id
        FROM carts
        WHERE coupon_code = ?
        LIMIT 1
    `, [coupon.code]);

    return {
        hasOrders: Boolean(order),
        hasCarts: Boolean(cart),
    };
}

export async function insertCoupon(data) {
    return withTransaction(async (tx) => {
        await tx.execute(`
            INSERT INTO coupons (
                code,
                description,
                discount_type,
                discount_value,
                minimum_order_amount,
                usage_limit,
                starts_at,
                expires_at,
                is_active
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            data.code,
            data.description,
            data.discountType,
            data.discountValue,
            data.minimumOrderAmount,
            data.usageLimit,
            data.startsAt,
            data.expiresAt,
            data.isActive ? 1 : 0,
        ]);

        const inserted = await tx.queryOne(`
            SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id
        `);

        return readCoupon(tx, inserted.id);
    });
}

export async function updateCoupon(
    id,
    changes,
    validateChanges,
) {
    return withTransaction(async (tx) => {
        const current = await lockCoupon(tx, id);
        const references = await getReferences(tx, current);

        validateChanges(current, changes, references);

        const assignments = [];
        const parameters = [];

        for (const [key, value] of Object.entries(changes)) {
            if (!Object.hasOwn(UPDATE_FIELDS, key)) {
                throw new ApiError(
                    422,
                    'Unsupported coupon update field.',
                    { code: 'ADMIN_COUPON_FIELD_INVALID' },
                );
            }

            assignments.push(`${UPDATE_FIELDS[key]} = ?`);

            parameters.push(
                key === 'isActive'
                    ? (value ? 1 : 0)
                    : value,
            );
        }

        if (assignments.length > 0) {
            await tx.execute(`
                UPDATE coupons
                SET ${assignments.join(', ')}
                WHERE id = ?
            `, [
                ...parameters,
                id,
            ]);
        }

        return readCoupon(tx, id);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function deleteCoupon(id) {
    return withTransaction(async (tx) => {
        const coupon = await lockCoupon(tx, id);

        const references = await getReferences(tx, coupon);

        if (
            coupon.usedCount > 0
            || references.hasOrders
            || references.hasCarts
        ) {
            throw new ApiError(
                409,
                'Referenced or previously used coupons cannot be deleted.',
                { code: 'ADMIN_COUPON_IN_USE' },
            );
        }

        if (coupon.isActive) {
            throw new ApiError(
                409,
                'Deactivate the coupon before deleting it.',
                { code: 'ADMIN_COUPON_ACTIVE' },
            );
        }

        await tx.execute(`
            DELETE FROM coupons
            WHERE id = ?
        `, [id]);

        return {
            id,
            deleted: true,
        };
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function listCouponOrders(id, query) {
    return withTransaction(async (tx) => {
        const coupon = await readCoupon(tx, id);

        if (!coupon) {
            throw new ApiError(
                404,
                'Coupon not found.',
                { code: 'ADMIN_COUPON_NOT_FOUND' },
            );
        }

        const conditions = ['coupon_id = ?'];
        const parameters = [id];

        if (query.status) {
            conditions.push('status = ?');
            parameters.push(query.status);
        }

        const where = conditions.join(' AND ');

        const count = await tx.queryOne(`
            SELECT COUNT(*) AS total
            FROM orders
            WHERE ${where}
        `, parameters);

        const rows = await tx.queryMany(`
            SELECT
                id,
                order_number,
                subtotal,
                discount_amount,
                total_amount,
                currency,
                status,
                payment_status,
                created_at
            FROM orders
            WHERE ${where}
            ORDER BY created_at DESC, id DESC
            LIMIT ? OFFSET ?
        `, [
            ...parameters,
            query.limit,
            (query.page - 1) * query.limit,
        ]);

        return {
            couponId: id,

            items: rows.map((row) => ({
                id: String(row.id),
                orderNumber: row.order_number,
                subtotal: String(row.subtotal),
                discountAmount: String(row.discount_amount),
                totalAmount: String(row.total_amount),
                currency: row.currency,
                status: row.status,
                paymentStatus: row.payment_status,
                createdAt: row.created_at,
            })),

            pagination: pagination(
                query,
                toCount(count.total),
            ),
        };
    }, {
        isolationLevel: 'REPEATABLE READ',
    });
}
