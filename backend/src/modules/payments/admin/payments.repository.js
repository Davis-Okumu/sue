import {
    queryOne,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

import {
    mapPaymentRecord,
    PAYMENT_RECORD_STATUSES,
    PAYMENT_INTEGRATION_CAPABILITIES,
} from '../payments.repository.js';

const SORT_OPTIONS = Object.freeze({
    newest: 'p.created_at DESC, p.id DESC',
    oldest: 'p.created_at ASC, p.id ASC',
    amount_high: 'p.amount DESC, p.id DESC',
    amount_low: 'p.amount ASC, p.id ASC',
    recently_updated: 'p.updated_at DESC, p.id DESC',
});

const PAYMENT_COLUMNS = `
    p.id,
    p.payment_reference,
    p.order_id,
    p.program_registration_id,
    p.method,
    p.amount,
    p.currency,
    p.status,
    p.is_test,
    p.completed_at,
    p.created_at,
    p.updated_at
`;

const TARGET_COLUMNS = `
    o.order_number,
    pr.registration_number,

    COALESCE(
        o.customer_id,
        pr.customer_id
    ) AS customer_id,

    COALESCE(
        o.customer_name,
        NULLIF(
            TRIM(CONCAT_WS(
                ' ',
                c.first_name,
                c.last_name
            )),
            ''
        )
    ) AS customer_name,

    COALESCE(
        o.customer_email,
        c.email
    ) AS customer_email,

    COALESCE(
        o.status,
        pr.status
    ) AS target_status,

    COALESCE(
        o.payment_status,
        pr.payment_status
    ) AS target_payment_status,

    COALESCE(
        o.total_amount,
        pr.amount
    ) AS target_amount,

    COALESCE(
        o.currency,
        pr.currency
    ) AS target_currency
`;

const TARGET_JOINS = `
    LEFT JOIN orders o
        ON o.id = p.order_id

    LEFT JOIN program_registrations pr
        ON pr.id = p.program_registration_id

    LEFT JOIN customers c
        ON c.id = COALESCE(
            o.customer_id,
            pr.customer_id
        )
`;

function safeCount(value) {
    const result = Number(value);

    if (
        !Number.isSafeInteger(result)
        || result < 0
    ) {
        throw new ApiError(
            500,
            'Invalid payment count.',
            { code: 'PAYMENT_COUNT_INVALID' },
        );
    }

    return result;
}

function escapeLike(value) {
    return value
        .replaceAll('!', '!!')
        .replaceAll('%', '!%')
        .replaceAll('_', '!_');
}

function mapAdminPayment(row) {
    const payment = mapPaymentRecord(row);

    const targetAmount = row.target_amount == null
        ? null
        : String(row.target_amount);

    return {
        ...payment,

        environment: 'test',

        customer: {
            id: row.customer_id == null
                ? null
                : String(row.customer_id),

            name: row.customer_name ?? null,
            email: row.customer_email ?? null,
        },

        target: {
            id: payment.targetId,
            type: payment.targetType,

            reference:
                row.order_number
                ?? row.registration_number
                ?? null,

            status: row.target_status ?? null,

            paymentStatus:
                row.target_payment_status ?? null,

            amount: targetAmount,

            currency: row.target_currency ?? null,
        },

        consistency: {
            amountMatches:
                targetAmount === payment.amount,

            currencyMatches:
                row.target_currency === payment.currency,

            providerVerified: false,
            settlementVerified: false,
        },

        administrativeActions: {
            canRefund: false,
            canReconcile: false,
            canMarkPaid: false,
        },
    };
}

function buildFilters(options) {
    const conditions = ['1 = 1'];
    const parameters = [];

    if (options.search) {
        const pattern = `%${escapeLike(options.search)}%`;

        conditions.push(`
            (
                p.payment_reference LIKE ? ESCAPE '!'
                OR o.order_number LIKE ? ESCAPE '!'
                OR pr.registration_number LIKE ? ESCAPE '!'
                OR o.customer_name LIKE ? ESCAPE '!'
                OR o.customer_email LIKE ? ESCAPE '!'
                OR c.email LIKE ? ESCAPE '!'
                OR CONCAT_WS(
                    ' ',
                    c.first_name,
                    c.last_name
                ) LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
        );
    }

    if (options.status) {
        conditions.push('p.status = ?');
        parameters.push(options.status);
    }

    if (options.method) {
        conditions.push('p.method = ?');
        parameters.push(options.method);
    }

    if (options.currency) {
        conditions.push('p.currency = ?');
        parameters.push(options.currency);
    }

    if (options.targetType === 'order') {
        conditions.push('p.order_id IS NOT NULL');
    }

    if (options.targetType === 'program_registration') {
        conditions.push(
            'p.program_registration_id IS NOT NULL',
        );
    }

    if (options.environment === 'test') {
        conditions.push('p.is_test = 1');
    }

    if (options.environment === 'live') {
        conditions.push('p.is_test = 0');
    }

    if (options.customerId) {
        conditions.push(`
            COALESCE(
                o.customer_id,
                pr.customer_id
            ) = ?
        `);

        parameters.push(options.customerId);
    }

    if (options.createdFrom) {
        conditions.push('p.created_at >= ?');
        parameters.push(options.createdFrom);
    }

    if (options.createdTo) {
        conditions.push(
            'p.created_at < DATE_ADD(?, INTERVAL 1 DAY)',
        );

        parameters.push(options.createdTo);
    }

    return {
        where: conditions.join(' AND '),
        parameters,
    };
}

export async function getAdminPaymentsOverview(options) {
    const { where, parameters } = buildFilters(options);

    return withTransaction(
        async (transaction) => {
            const rows = await transaction.queryMany(
                `
                SELECT
                    p.status,
                    p.currency,
                    p.is_test,
                    p.method,

                    COUNT(*) AS total,

                    CAST(
                        COALESCE(SUM(p.amount), 0)
                        AS CHAR
                    ) AS recorded_amount

                FROM payments p

                ${TARGET_JOINS}

                WHERE ${where}

                GROUP BY
                    p.status,
                    p.currency,
                    p.is_test,
                    p.method
                `,
                parameters,
            );

            const statusCounts = Object.fromEntries(
                PAYMENT_RECORD_STATUSES.map(
                    (status) => [status, 0],
                ),
            );

            const groups = [];

            let totalPayments = 0;
            let testPayments = 0;
            let unexpectedLiveRecords = 0;

            for (const row of rows) {
                const count = safeCount(row.total);

                const isTest =
                    row.is_test === true
                    || row.is_test === 1
                    || row.is_test === '1';

                if (
                    !Object.hasOwn(
                        statusCounts,
                        row.status,
                    )
                ) {
                    throw new ApiError(
                        500,
                        'Unsupported stored payment status.',
                        {
                            code: 'PAYMENT_DATA_INCONSISTENT',
                        },
                    );
                }

                statusCounts[row.status] += count;
                totalPayments += count;

                if (isTest) {
                    testPayments += count;
                } else {
                    unexpectedLiveRecords += count;
                }

                groups.push({
                    status: row.status,
                    currency: row.currency,
                    method: row.method,
                    count,

                    recordedAmount:
                        String(row.recorded_amount),

                    isTest,

                    financiallySettled: false,
                });
            }

            return {
                totalPayments,
                testPayments,
                unexpectedLiveRecords,
                statusCounts,

                pendingPayments:
                    statusCounts.pending,

                completedPaymentRecords:
                    statusCounts.completed,

                failedPayments:
                    statusCounts.failed,

                cancelledPayments:
                    statusCounts.cancelled,

                refundedPaymentRecords:
                    statusCounts.refunded,

                amountsByCurrencyAndStatus: groups,

                verifiedRevenue: {
                    available: false,
                    amount: null,
                    reason: 'LIVE_SETTLEMENT_UNAVAILABLE',
                },

                verifiedRefunds: {
                    available: false,
                    amount: null,
                    reason: 'REFUND_INTEGRATION_UNAVAILABLE',
                },

                capabilities:
                    PAYMENT_INTEGRATION_CAPABILITIES,

                dateBasis: 'payment_created_at',
            };
        },

        { isolationLevel: 'REPEATABLE READ' },
    );
}

export async function listAdminPayments(options) {
    const { where, parameters } = buildFilters(options);

    if (!Object.hasOwn(SORT_OPTIONS, options.sort)) {
        throw new ApiError(
            400,
            'Invalid payment sorting.',
            { code: 'INVALID_PAYMENT_SORT' },
        );
    }

    return withTransaction(
        async (transaction) => {
            const count = await transaction.queryOne(
                `
                SELECT COUNT(*) AS total

                FROM payments p

                ${TARGET_JOINS}

                WHERE ${where}
                `,
                parameters,
            );

            const rows = await transaction.queryMany(
                `
                SELECT
                    ${PAYMENT_COLUMNS},
                    ${TARGET_COLUMNS}

                FROM payments p

                ${TARGET_JOINS}

                WHERE ${where}

                ORDER BY ${SORT_OPTIONS[options.sort]}

                LIMIT ? OFFSET ?
                `,
                [
                    ...parameters,
                    options.limit,
                    options.offset,
                ],
            );

            const total = safeCount(count.total);

            const items = rows.map(mapAdminPayment);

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

                livePaymentsAvailable: false,
                refundsAvailable: false,
            };
        },

        { isolationLevel: 'REPEATABLE READ' },
    );
}

export async function getAdminPaymentDetails(paymentId) {
    const row = await queryOne(
        `
        SELECT
            ${PAYMENT_COLUMNS},
            ${TARGET_COLUMNS}

        FROM payments p

        ${TARGET_JOINS}

        WHERE p.id = ?

        LIMIT 1
        `,
        [paymentId],
    );

    if (!row) {
        throw new ApiError(
            404,
            'Payment not found.',
            { code: 'PAYMENT_NOT_FOUND' },
        );
    }

    return {
        ...mapAdminPayment(row),

        providerInformation: {
            available: false,
            provider: null,
            providerReference: null,
            transactionId: null,
            verified: false,
        },

        refundInformation: {
            available: false,
            recordedAsRefunded: row.status === 'refunded',
            providerVerified: false,
            refundHistoryAvailable: false,
        },

        reconciliationInformation: {
            available: false,
            lastReconciledAt: null,
            reconciliationHistoryAvailable: false,
        },

        capabilities:
            PAYMENT_INTEGRATION_CAPABILITIES,
    };
}
