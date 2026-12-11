import {
    queryOne,
    queryMany,
} from '../../../config/database.js';

const VERIFIED_PAYMENT_FILTER = `
    is_test = FALSE
    AND method <> 'sandbox'
    AND status = 'completed'
    AND completed_at IS NOT NULL
`;

const VERIFIED_ORDER_FILTER = `
    o.payment_status = 'paid'
    AND o.status IN (
        'confirmed',
        'processing',
        'shipped',
        'delivered'
    )
    AND EXISTS (
        SELECT 1
        FROM payments p
        WHERE p.order_id = o.id
          AND p.is_test = FALSE
          AND p.method <> 'sandbox'
          AND p.status = 'completed'
          AND p.completed_at IS NOT NULL
          AND p.currency = o.currency
          AND p.amount = o.total_amount
    )
`;

// ==================================================
// REVENUE
// ==================================================

export async function getRevenueSummary({
    todayStart,
    monthStart,
    now,
    currency = 'KES',
}) {
    return queryOne(
        `SELECT
            COALESCE(SUM(
                CASE
                    WHEN completed_at >= ?
                    THEN amount
                    ELSE 0
                END
            ), 0) AS todayRevenue,

            COALESCE(SUM(
                CASE
                    WHEN completed_at >= ?
                    THEN amount
                    ELSE 0
                END
            ), 0) AS monthRevenue,

            COALESCE(SUM(amount), 0) AS totalRevenue,

            COUNT(*) AS completedPayments

         FROM payments
         WHERE ${VERIFIED_PAYMENT_FILTER}
           AND currency = ?
           AND completed_at < ?`,
        [
            todayStart,
            monthStart,
            currency,
            now,
        ],
    );
}

// ==================================================
// ORDERS
// ==================================================

export async function getOrderSummary() {
    return queryOne(
        `SELECT
            COUNT(*) AS total,

            COUNT(CASE
                WHEN status = 'pending_payment'
                THEN 1
            END) AS pendingPayment,

            COUNT(CASE
                WHEN status = 'confirmed'
                THEN 1
            END) AS confirmed,

            COUNT(CASE
                WHEN status = 'processing'
                THEN 1
            END) AS processing,

            COUNT(CASE
                WHEN status = 'shipped'
                THEN 1
            END) AS shipped,

            COUNT(CASE
                WHEN status = 'delivered'
                THEN 1
            END) AS delivered,

            COUNT(CASE
                WHEN status = 'cancelled'
                THEN 1
            END) AS cancelled,

            COUNT(CASE
                WHEN status = 'refunded'
                THEN 1
            END) AS refunded

         FROM orders`,
    );
}

// ==================================================
// BOOKS AND INVENTORY
// ==================================================

export async function getBookSummary(
    lowStockThreshold = 5,
) {
    return queryOne(
        `SELECT
            COUNT(*) AS total,

            COUNT(CASE
                WHEN status = 'published'
                THEN 1
            END) AS published,

            COUNT(CASE
                WHEN status = 'draft'
                THEN 1
            END) AS draft,

            COUNT(CASE
                WHEN status = 'archived'
                THEN 1
            END) AS archived,

            COUNT(CASE
                WHEN status = 'published'
                 AND stock_quantity = 0
                THEN 1
            END) AS outOfStock,

            COUNT(CASE
                WHEN status = 'published'
                 AND stock_quantity BETWEEN 1 AND ?
                THEN 1
            END) AS lowStock,

            COALESCE(SUM(
                CASE
                    WHEN status = 'published'
                    THEN stock_quantity
                    ELSE 0
                END
            ), 0) AS availableUnits

         FROM books`,
        [lowStockThreshold],
    );
}

// ==================================================
// CUSTOMERS
// ==================================================

export async function getCustomerSummary({
    todayStart,
    monthStart,
    now,
}) {
    return queryOne(
        `SELECT
            COUNT(*) AS total,

            COUNT(CASE
                WHEN status = 'active'
                THEN 1
            END) AS active,

            COUNT(CASE
                WHEN status = 'suspended'
                THEN 1
            END) AS suspended,

            COUNT(CASE
                WHEN status = 'inactive'
                THEN 1
            END) AS inactive,

            COUNT(CASE
                WHEN created_at >= ?
                 AND created_at < ?
                THEN 1
            END) AS newToday,

            COUNT(CASE
                WHEN created_at >= ?
                 AND created_at < ?
                THEN 1
            END) AS newThisMonth

         FROM customers`,
        [
            todayStart,
            now,
            monthStart,
            now,
        ],
    );
}

// ==================================================
// PROGRAMS
// ==================================================

export async function getProgramSummary() {
    return queryOne(
        `SELECT
            COUNT(*) AS total,

            COUNT(CASE
                WHEN status = 'published'
                THEN 1
            END) AS published,

            COUNT(CASE
                WHEN status = 'published'
                 AND registration_open = TRUE
                THEN 1
            END) AS registrationOpen,

            COUNT(CASE
                WHEN status = 'coming_soon'
                THEN 1
            END) AS comingSoon,

            COUNT(CASE
                WHEN status = 'completed'
                THEN 1
            END) AS completed

         FROM programs`,
    );
}

export async function getRegistrationSummary() {
    return queryOne(
        `SELECT
            COUNT(*) AS total,

            COUNT(CASE
                WHEN status = 'pending'
                THEN 1
            END) AS pending,

            COUNT(CASE
                WHEN status = 'confirmed'
                THEN 1
            END) AS confirmed,

            COUNT(CASE
                WHEN status = 'completed'
                THEN 1
            END) AS completed,

            COUNT(CASE
                WHEN status = 'cancelled'
                THEN 1
            END) AS cancelled

         FROM program_registrations`,
    );
}

// ==================================================
// PAYMENTS
// ==================================================

export async function getPaymentSummary() {
    return queryMany(
        `SELECT
            is_test AS isTest,
            status,
            COUNT(*) AS total

         FROM payments
         GROUP BY is_test, status
         ORDER BY is_test, status`,
    );
}

// ==================================================
// CUSTOMER SUPPORT
// ==================================================

export async function getSupportSummary() {
    return queryOne(
        `SELECT
            COUNT(*) AS total,

            COUNT(CASE
                WHEN status = 'new'
                THEN 1
            END) AS newMessages,

            COUNT(CASE
                WHEN status = 'read'
                THEN 1
            END) AS readMessages,

            COUNT(CASE
                WHEN status = 'resolved'
                THEN 1
            END) AS resolved,

            COUNT(CASE
                WHEN status IN ('new', 'read')
                THEN 1
            END) AS unresolved

         FROM contact_messages`,
    );
}

// ==================================================
// NEWSLETTER
// ==================================================

export async function getNewsletterSummary() {
    return queryOne(
        `SELECT
            COUNT(*) AS total,

            COUNT(CASE
                WHEN status = 'subscribed'
                THEN 1
            END) AS subscribed,

            COUNT(CASE
                WHEN status = 'subscribed'
                 AND consent_accepted_at IS NOT NULL
                 AND privacy_policy_version IS NOT NULL
                 AND consent_version IS NOT NULL
                THEN 1
            END) AS consentVerified,

            COUNT(CASE
                WHEN status = 'pending'
                THEN 1
            END) AS pending,

            COUNT(CASE
                WHEN status = 'unsubscribed'
                THEN 1
            END) AS unsubscribed

         FROM newsletter_subscribers`,
    );
}

// ==================================================
// SALES TREND
// ==================================================

export async function getSalesTrend({
    start,
    end,
    groupBy = 'day',
    currency = 'KES',
}) {
    const periodExpression = groupBy === 'month'
        ? "DATE_FORMAT(DATE_ADD(completed_at, INTERVAL 3 HOUR), '%Y-%m')"
        : "DATE_FORMAT(DATE_ADD(completed_at, INTERVAL 3 HOUR), '%Y-%m-%d')";

    return queryMany(
        `SELECT
            ${periodExpression} AS period,
            COALESCE(SUM(amount), 0) AS revenue,
            COUNT(*) AS paymentCount

         FROM payments
         WHERE ${VERIFIED_PAYMENT_FILTER}
           AND currency = ?
           AND completed_at >= ?
           AND completed_at < ?

         GROUP BY ${periodExpression}
         ORDER BY period ASC`,
        [
            currency,
            start,
            end,
        ],
    );
}

// ==================================================
// RECENT ORDERS
// ==================================================

export async function getRecentOrders(limit = 10) {
    return queryMany(
        `SELECT
            CAST(o.id AS CHAR) AS id,
            o.order_number AS orderNumber,
            o.customer_name AS customerName,
            o.total_amount AS totalAmount,
            o.currency,
            o.status,
            o.payment_status AS paymentStatus,
            o.created_at AS createdAt,

            EXISTS (
                SELECT 1
                FROM payments p
                WHERE p.order_id = o.id
                  AND p.is_test = TRUE
            ) AS hasTestPayment

         FROM orders o
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT ?`,
        [limit],
    );
}

// ==================================================
// TOP SELLING BOOKS
// ==================================================

export async function getTopSellingBooks({
    start,
    end,
    limit = 5,
    currency = 'KES',
}) {
    return queryMany(
        `SELECT
            CAST(b.id AS CHAR) AS id,
            b.title,
            b.author,
            b.cover_image AS coverImage,
            SUM(oi.quantity) AS quantitySold,
            SUM(oi.total_price) AS grossItemValue,
            COUNT(DISTINCT o.id) AS orderCount

         FROM order_items oi

         INNER JOIN orders o
            ON o.id = oi.order_id

         INNER JOIN books b
            ON b.id = oi.book_id

         WHERE ${VERIFIED_ORDER_FILTER}
           AND o.currency = ?
           AND o.created_at >= ?
           AND o.created_at < ?

         GROUP BY
            b.id,
            b.title,
            b.author,
            b.cover_image

         ORDER BY
            quantitySold DESC,
            b.id ASC

         LIMIT ?`,
        [
            currency,
            start,
            end,
            limit,
        ],
    );
}

// ==================================================
// INVENTORY ALERTS
// ==================================================

export async function getLowStockBooks({
    threshold = 5,
    limit = 10,
} = {}) {
    return queryMany(
        `SELECT
            CAST(id AS CHAR) AS id,
            title,
            author,
            cover_image AS coverImage,
            stock_quantity AS stockQuantity,
            status

         FROM books
         WHERE status = 'published'
           AND stock_quantity <= ?

         ORDER BY stock_quantity ASC, id ASC
         LIMIT ?`,
        [
            threshold,
            limit,
        ],
    );
}

// ==================================================
// ORDER ALERTS
// ==================================================

export async function getOrderAlerts() {
    return queryOne(
        `SELECT
            COUNT(CASE
                WHEN status = 'pending_payment'
                 AND (
                    expires_at IS NULL
                    OR expires_at > UTC_TIMESTAMP()
                 )
                THEN 1
            END) AS awaitingPayment,

            COUNT(CASE
                WHEN status = 'pending_payment'
                 AND expires_at <= UTC_TIMESTAMP()
                THEN 1
            END) AS expiredPendingOrders,

            COUNT(CASE
                WHEN status = 'confirmed'
                THEN 1
            END) AS awaitingProcessing,

            COUNT(CASE
                WHEN status = 'processing'
                THEN 1
            END) AS awaitingDispatch

         FROM orders`,
    );
}
