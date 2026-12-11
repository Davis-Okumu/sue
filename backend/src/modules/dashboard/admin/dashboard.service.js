import * as repository from './dashboard.repository.js';

const BUSINESS_CURRENCY = 'KES';
const BUSINESS_TIMEZONE = 'Africa/Nairobi';

const DAY_MS = 24 * 60 * 60 * 1000;
const TIMEZONE_OFFSET_MS = 3 * 60 * 60 * 1000;

// Current schema only supports sandbox payments.
// Do not enable without verified live payment integration.

const LIVE_REVENUE_AVAILABLE = false;

function toDatabaseDate(date) {
    return date
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');
}

function getLocalDate(now) {
    return new Date(
        now.getTime() + TIMEZONE_OFFSET_MS,
    );
}

function localToUtc(date) {
    return new Date(
        date.getTime() - TIMEZONE_OFFSET_MS,
    );
}

function getBusinessBoundaries(now = new Date()) {
    const local = getLocalDate(now);

    const localToday = new Date(Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth(),
        local.getUTCDate(),
    ));

    const localMonth = new Date(Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth(),
        1,
    ));

    return {
        todayStart: toDatabaseDate(
            localToUtc(localToday),
        ),

        monthStart: toDatabaseDate(
            localToUtc(localMonth),
        ),

        now: toDatabaseDate(now),
    };
}

function getPeriodRange(
    period,
    now = new Date(),
) {
    const local = getLocalDate(now);

    const localToday = new Date(Date.UTC(
        local.getUTCFullYear(),
        local.getUTCMonth(),
        local.getUTCDate(),
    ));

    const monthly = period === '12m';

    let localStart;

    if (monthly) {
        localStart = new Date(Date.UTC(
            local.getUTCFullYear(),
            local.getUTCMonth() - 11,
            1,
        ));
    } else {
        const days = {
            '7d': 7,
            '30d': 30,
            '90d': 90,
        }[period];

        if (!days) {
            throw new Error(
                'Unsupported dashboard period.',
            );
        }

        localStart = new Date(
            localToday.getTime()
            - ((days - 1) * DAY_MS),
        );
    }

    return {
        start: toDatabaseDate(
            localToUtc(localStart),
        ),

        end: toDatabaseDate(now),

        localStart,
        localToday,

        groupBy: monthly ? 'month' : 'day',
    };
}

function count(value) {
    const result = Number(value ?? 0);

    if (
        !Number.isSafeInteger(result)
        || result < 0
    ) {
        throw new Error(
            'Invalid dashboard count.',
        );
    }

    return result;
}

function normalizeCounts(row = {}) {
    return Object.fromEntries(
        Object.entries(row ?? {}).map(
            ([key, value]) => [
                key,
                count(value),
            ],
        ),
    );
}

function money(value) {
    const text = String(value ?? '0');

    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) {
        throw new Error(
            'Invalid dashboard monetary value.',
        );
    }

    const [whole, fraction = ''] =
        text.split('.');

    return `${whole}.${fraction.padEnd(2, '0')}`;
}

function emptyPaymentSummary() {
    return {
        total: 0,
        pending: 0,
        completed: 0,
        failed: 0,
        cancelled: 0,
        refunded: 0,
    };
}

function normalizePayments(rows) {
    const result = {
        live: emptyPaymentSummary(),
        sandbox: emptyPaymentSummary(),
    };

    for (const row of rows) {
        const isTest = Number(row.isTest);

        if (isTest !== 0 && isTest !== 1) {
            throw new Error(
                'Invalid payment classification.',
            );
        }

        const group = isTest === 1
            ? result.sandbox
            : result.live;

        if (
            row.status === 'total'
            || !Object.hasOwn(group, row.status)
        ) {
            throw new Error(
                'Unknown payment status.',
            );
        }

        const total = count(row.total);

        group[row.status] += total;
        group.total += total;
    }

    return result;
}

function buildSalesSeries(rows, range) {
    const values = new Map(
        rows.map((row) => [
            row.period,
            {
                revenue: money(row.revenue),
                paymentCount: count(
                    row.paymentCount,
                ),
            },
        ]),
    );

    const result = [];

    const cursor = new Date(
        range.localStart.getTime(),
    );

    while (
        cursor.getTime()
        <= range.localToday.getTime()
    ) {
        const period = cursor
            .toISOString()
            .slice(
                0,
                range.groupBy === 'month' ? 7 : 10,
            );

        const value = values.get(period) ?? {
            revenue: '0.00',
            paymentCount: 0,
        };

        result.push({
            period,
            ...value,
        });

        if (range.groupBy === 'month') {
            cursor.setUTCMonth(
                cursor.getUTCMonth() + 1,
            );
        } else {
            cursor.setUTCDate(
                cursor.getUTCDate() + 1,
            );
        }
    }

    return result;
}

// ==================================================
// OVERVIEW
// ==================================================

export async function getDashboardOverview({
    lowStockThreshold = 5,
} = {}) {
    const now = new Date();

    const boundaries = getBusinessBoundaries(now);

    const [
        revenue,
        orders,
        books,
        customers,
        programs,
        registrations,
        payments,
        support,
        newsletter,
    ] = await Promise.all([
        LIVE_REVENUE_AVAILABLE
            ? repository.getRevenueSummary({
                ...boundaries,
                currency: BUSINESS_CURRENCY,
            })
            : Promise.resolve(null),

        repository.getOrderSummary(),

        repository.getBookSummary(
            lowStockThreshold,
        ),

        repository.getCustomerSummary(
            boundaries,
        ),

        repository.getProgramSummary(),

        repository.getRegistrationSummary(),

        repository.getPaymentSummary(),

        repository.getSupportSummary(),

        repository.getNewsletterSummary(),
    ]);

    return {
        currency: BUSINESS_CURRENCY,
        timezone: BUSINESS_TIMEZONE,
        generatedAt: now.toISOString(),

        revenue: {
            available: LIVE_REVENUE_AVAILABLE,

            today: money(
                revenue?.todayRevenue,
            ),

            thisMonth: money(
                revenue?.monthRevenue,
            ),

            total: money(
                revenue?.totalRevenue,
            ),

            completedPayments: count(
                revenue?.completedPayments,
            ),

            excludesSandbox: true,

            unavailableReason:
                LIVE_REVENUE_AVAILABLE
                    ? null
                    : 'LIVE_PAYMENT_INTEGRATION_REQUIRED',
        },

        orders: normalizeCounts(orders),
        books: normalizeCounts(books),
        customers: normalizeCounts(customers),
        programs: normalizeCounts(programs),

        registrations:
            normalizeCounts(registrations),

        payments: normalizePayments(payments),

        support: normalizeCounts(support),

        newsletter:
            normalizeCounts(newsletter),

        lowStockThreshold,
    };
}

// ==================================================
// SALES
// ==================================================

export async function getDashboardSales({
    period = '30d',
} = {}) {
    const now = new Date();

    const range = getPeriodRange(
        period,
        now,
    );

    const rows = LIVE_REVENUE_AVAILABLE
        ? await repository.getSalesTrend({
            start: range.start,
            end: range.end,
            groupBy: range.groupBy,
            currency: BUSINESS_CURRENCY,
        })
        : [];

    return {
        available: LIVE_REVENUE_AVAILABLE,

        unavailableReason:
            LIVE_REVENUE_AVAILABLE
                ? null
                : 'LIVE_PAYMENT_INTEGRATION_REQUIRED',

        currency: BUSINESS_CURRENCY,
        timezone: BUSINESS_TIMEZONE,
        period,
        groupBy: range.groupBy,
        excludesSandbox: true,
        generatedAt: now.toISOString(),

        series: buildSalesSeries(
            rows,
            range,
        ),
    };
}

// ==================================================
// RECENT ORDERS
// ==================================================

export async function getDashboardRecentOrders({
    limit = 10,
} = {}) {
    const rows =
        await repository.getRecentOrders(limit);

    return {
        items: rows.map((row) => ({
            id: String(row.id),
            orderNumber: row.orderNumber,
            customerName: row.customerName,
            totalAmount: money(row.totalAmount),
            currency: row.currency,
            status: row.status,
            paymentStatus: row.paymentStatus,

            hasTestPayment:
                Number(row.hasTestPayment) === 1,

            createdAt: row.createdAt,
        })),

        limit,
    };
}

// ==================================================
// TOP BOOKS
// ==================================================

export async function getDashboardTopBooks({
    period = '30d',
    limit = 5,
} = {}) {
    const range = getPeriodRange(period);

    const rows = LIVE_REVENUE_AVAILABLE
        ? await repository.getTopSellingBooks({
            start: range.start,
            end: range.end,
            limit,
            currency: BUSINESS_CURRENCY,
        })
        : [];

    return {
        available: LIVE_REVENUE_AVAILABLE,

        unavailableReason:
            LIVE_REVENUE_AVAILABLE
                ? null
                : 'LIVE_PAYMENT_INTEGRATION_REQUIRED',

        currency: BUSINESS_CURRENCY,
        period,
        limit,
        excludesSandbox: true,

        items: rows.map((row) => ({
            id: String(row.id),
            title: row.title,
            author: row.author,
            coverImage: row.coverImage,
            quantitySold: count(row.quantitySold),
            grossItemValue: money(row.grossItemValue),
            orderCount: count(row.orderCount),
        })),
    };
}

// ==================================================
// ALERTS
// ==================================================

export async function getDashboardAlerts({
    threshold = 5,
    limit = 10,
} = {}) {
    const [
        books,
        inventory,
        orders,
        support,
        registrations,
    ] = await Promise.all([
        repository.getLowStockBooks({
            threshold,
            limit,
        }),

        repository.getBookSummary(threshold),

        repository.getOrderAlerts(),

        repository.getSupportSummary(),

        repository.getRegistrationSummary(),
    ]);

    return {
        inventory: {
            threshold,

            lowStockCount:
                count(inventory.lowStock),

            outOfStockCount:
                count(inventory.outOfStock),

            items: books.map((book) => ({
                id: String(book.id),
                title: book.title,
                author: book.author,
                coverImage: book.coverImage,

                stockQuantity:
                    count(book.stockQuantity),

                stockStatus:
                    Number(book.stockQuantity) === 0
                        ? 'out_of_stock'
                        : 'low_stock',
            })),
        },

        orders: normalizeCounts(orders),

        support: {
            newMessages:
                count(support.newMessages),

            unresolved:
                count(support.unresolved),
        },

        programs: {
            pendingRegistrations:
                count(registrations.pending),
        },

        generatedAt: new Date().toISOString(),
    };
}
