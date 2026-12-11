import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import {
    ApiError,
} from '../../../utils/api-error.js';

import {
    findCustomerById,
    lockCustomerById,
    invalidateAuthenticationCodes,
    invalidatePasswordResetTokens,
    AUTH_CODE_PURPOSES,
    AUTH_CUSTOMER_STATUSES,
} from '../../auth/auth.repository.js';

const CUSTOMER_COLUMNS = `
    c.id,
    c.first_name,
    c.last_name,
    c.email,
    c.phone,
    c.status,
    c.email_verified_at,
    c.last_login_at,
    c.created_at,
    c.updated_at
`;

const CUSTOMER_SORTS = Object.freeze({
    newest:
        'c.created_at DESC, c.id DESC',

    oldest:
        'c.created_at ASC, c.id ASC',

    name_asc:
        'c.first_name ASC, c.last_name ASC, c.id ASC',

    name_desc:
        'c.first_name DESC, c.last_name DESC, c.id DESC',

    recent_login:
        'c.last_login_at DESC, c.id DESC',

    most_orders:
        'order_count DESC, c.id DESC',
});

function count(value) {
    const result = Number(value ?? 0);

    if (
        !Number.isSafeInteger(result)
        || result < 0
    ) {
        throw new ApiError(
            500,
            'Invalid customer statistics.',
            {
                code: 'CUSTOMER_COUNT_INVALID',
            },
        );
    }

    return result;
}

function customerNotFound() {
    return ApiError.notFound(
        'Customer not found.',
        'CUSTOMER_NOT_FOUND',
    );
}

function mapCustomer(row) {
    return {
        id: String(row.id),

        firstName: row.first_name,

        lastName: row.last_name,

        fullName:
            `${row.first_name} ${row.last_name}`.trim(),

        email: row.email,

        phone: row.phone ?? null,

        status: row.status,

        emailVerified:
            Boolean(row.email_verified_at),

        emailVerifiedAt:
            row.email_verified_at ?? null,

        lastLoginAt:
            row.last_login_at ?? null,

        createdAt:
            row.created_at,

        updatedAt:
            row.updated_at,
    };
}

function escapeLike(value) {
    return value
        .replaceAll('!', '!!')
        .replaceAll('%', '!%')
        .replaceAll('_', '!_');
}

function buildFilters(options) {
    const conditions = ['1 = 1'];
    const parameters = [];

    if (options.search) {
        const pattern =
            `%${escapeLike(options.search)}%`;

        conditions.push(`
            (
                c.first_name LIKE ? ESCAPE '!'
                OR c.last_name LIKE ? ESCAPE '!'
                OR c.email LIKE ? ESCAPE '!'
                OR c.phone LIKE ? ESCAPE '!'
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
        );
    }

    if (options.status) {
        conditions.push('c.status = ?');
        parameters.push(options.status);
    }

    if (options.emailVerified === 'true') {
        conditions.push(
            'c.email_verified_at IS NOT NULL',
        );
    }

    if (options.emailVerified === 'false') {
        conditions.push(
            'c.email_verified_at IS NULL',
        );
    }

    return {
        where: conditions.join(' AND '),
        parameters,
    };
}

function paginate(items, total, options) {
    return {
        items,

        pagination: {
            page: options.page,
            limit: options.limit,
            total,

            totalPages:
                Math.ceil(total / options.limit),

            hasMore:
                options.offset + items.length < total,
        },
    };
}

async function requireCustomer(
    customerId,
    transaction = null,
) {
    const customer = await findCustomerById(
        customerId,
        {
            transaction,
            includeCredentials: false,
        },
    );

    if (!customer) {
        throw customerNotFound();
    }

    return customer;
}

// ==========================================================
// CUSTOMER OVERVIEW
// ==========================================================

export async function getAdminCustomerOverview() {
    return withTransaction(
        async (transaction) => {
            const summary = await transaction.queryOne(`
                SELECT
                    COUNT(*) AS total,

                    COALESCE(
                        SUM(status = 'active'),
                        0
                    ) AS active,

                    COALESCE(
                        SUM(status = 'suspended'),
                        0
                    ) AS suspended,

                    COALESCE(
                        SUM(status = 'inactive'),
                        0
                    ) AS inactive,

                    COALESCE(
                        SUM(email_verified_at IS NOT NULL),
                        0
                    ) AS verified,

                    COALESCE(
                        SUM(email_verified_at IS NULL),
                        0
                    ) AS unverified,

                    COALESCE(
                        SUM(
                            created_at >=
                            DATE_SUB(
                                DATE(
                                    UTC_TIMESTAMP()
                                    + INTERVAL 3 HOUR
                                ),
                                INTERVAL 3 HOUR
                            )
                        ),
                        0
                    ) AS new_today,

                    COALESCE(
                        SUM(
                            created_at >=
                            DATE_SUB(
                                DATE_FORMAT(
                                    UTC_TIMESTAMP()
                                    + INTERVAL 3 HOUR,
                                    '%Y-%m-01'
                                ),
                                INTERVAL 3 HOUR
                            )
                        ),
                        0
                    ) AS new_this_month

                FROM customers
            `);

            const registrationTrend =
                await transaction.queryMany(`
                    SELECT
                        DATE(
                            created_at + INTERVAL 3 HOUR
                        ) AS registration_date,

                        COUNT(*) AS total

                    FROM customers

                    WHERE created_at >=
                        DATE_SUB(
                            DATE_SUB(
                                DATE(
                                    UTC_TIMESTAMP()
                                    + INTERVAL 3 HOUR
                                ),
                                INTERVAL 29 DAY
                            ),
                            INTERVAL 3 HOUR
                        )

                    GROUP BY registration_date

                    ORDER BY registration_date ASC
                `);

            const purchasingCustomers =
                await transaction.queryOne(`
                    SELECT
                        COUNT(
                            DISTINCT customer_id
                        ) AS total

                    FROM orders

                    WHERE customer_id IS NOT NULL

                    AND status IN (
                        'confirmed',
                        'processing',
                        'shipped',
                        'delivered'
                    )
                `);

            const programCustomers =
                await transaction.queryOne(`
                    SELECT
                        COUNT(
                            DISTINCT customer_id
                        ) AS total

                    FROM program_registrations

                    WHERE status IN (
                        'pending',
                        'confirmed',
                        'completed'
                    )
                `);

            return {
                totalCustomers:
                    count(summary.total),

                activeCustomers:
                    count(summary.active),

                suspendedCustomers:
                    count(summary.suspended),

                inactiveCustomers:
                    count(summary.inactive),

                verifiedCustomers:
                    count(summary.verified),

                unverifiedCustomers:
                    count(summary.unverified),

                newToday:
                    count(summary.new_today),

                newThisMonth:
                    count(summary.new_this_month),

                customersWithAcceptedOrders:
                    count(purchasingCustomers.total),

                customersWithProgramRegistrations:
                    count(programCustomers.total),

                registrationTrend:
                    registrationTrend.map((row) => ({
                        date: row.registration_date,
                        count: count(row.total),
                    })),

                timezone: 'Africa/Nairobi',

                verifiedRevenueAvailable: false,
            };
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==========================================================
// CUSTOMER DIRECTORY
// ==========================================================

export async function listAdminCustomers(options) {
    const { where, parameters } =
        buildFilters(options);

    if (
        !Object.hasOwn(
            CUSTOMER_SORTS,
            options.sort,
        )
    ) {
        throw ApiError.badRequest(
            'Invalid customer sorting.',
            'CUSTOMER_SORT_INVALID',
        );
    }

    return withTransaction(
        async (transaction) => {
            const totalRow =
                await transaction.queryOne(
                    `
                    SELECT COUNT(*) AS total

                    FROM customers c

                    WHERE ${where}
                    `,
                    parameters,
                );

            const rows =
                await transaction.queryMany(
                    `
                    SELECT
                        ${CUSTOMER_COLUMNS},

                        (
                            SELECT COUNT(*)

                            FROM orders o

                            WHERE o.customer_id = c.id
                        ) AS order_count,

                        (
                            SELECT COUNT(*)

                            FROM program_registrations pr

                            WHERE pr.customer_id = c.id
                        ) AS registration_count

                    FROM customers c

                    WHERE ${where}

                    ORDER BY
                        ${CUSTOMER_SORTS[options.sort]}

                    LIMIT ? OFFSET ?
                    `,
                    [
                        ...parameters,
                        options.limit,
                        options.offset,
                    ],
                );

            const items = rows.map((row) => ({
                ...mapCustomer(row),

                orderCount:
                    count(row.order_count),

                registrationCount:
                    count(row.registration_count),
            }));

            return paginate(
                items,
                count(totalRow.total),
                options,
            );
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==========================================================
// CUSTOMER PROFILE
// ==========================================================

export async function getAdminCustomerDetails(customerId) {
    return withTransaction(
        async (transaction) => {
            const customer = await requireCustomer(
                customerId,
                transaction,
            );

            const orders =
                await transaction.queryOne(
                    `
                    SELECT
                        COUNT(*) AS total,

                        COALESCE(
                            SUM(
                                status = 'pending_payment'
                            ),
                            0
                        ) AS pending,

                        COALESCE(
                            SUM(status = 'delivered'),
                            0
                        ) AS delivered,

                        COALESCE(
                            SUM(status = 'cancelled'),
                            0
                        ) AS cancelled

                    FROM orders

                    WHERE customer_id = ?
                    `,
                    [customerId],
                );

            const registrations =
                await transaction.queryOne(
                    `
                    SELECT
                        COUNT(*) AS total,

                        COALESCE(
                            SUM(status = 'pending'),
                            0
                        ) AS pending,

                        COALESCE(
                            SUM(status = 'confirmed'),
                            0
                        ) AS confirmed,

                        COALESCE(
                            SUM(status = 'completed'),
                            0
                        ) AS completed

                    FROM program_registrations

                    WHERE customer_id = ?
                    `,
                    [customerId],
                );

            const paymentRecords =
                await transaction.queryOne(
                    `
                    SELECT
                        COUNT(*) AS total,

                        COALESCE(
                            SUM(p.is_test = 1),
                            0
                        ) AS test_records

                    FROM payments p

                    LEFT JOIN orders o
                        ON o.id = p.order_id

                    LEFT JOIN program_registrations pr
                        ON pr.id =
                            p.program_registration_id

                    WHERE o.customer_id = ?
                        OR pr.customer_id = ?
                    `,
                    [
                        customerId,
                        customerId,
                    ],
                );

            return {
                ...mapCustomer(customer),

                security: {
                    lockedUntil:
                        customer.locked_until ?? null,

                    failedLoginAttempts:
                        count(
                            customer.failed_login_attempts,
                        ),

                    canSignIn:
                        customer.status === 'active',
                },

                legalConsent: {
                    termsAcceptedAt:
                        customer.terms_accepted_at ?? null,

                    termsVersion:
                        customer.terms_version ?? null,

                    privacyAcceptedAt:
                        customer.privacy_accepted_at ?? null,

                    privacyPolicyVersion:
                        customer.privacy_policy_version
                        ?? null,
                },

                statistics: {
                    orders: {
                        total: count(orders.total),
                        pending: count(orders.pending),
                        delivered: count(orders.delivered),
                        cancelled: count(orders.cancelled),
                    },

                    registrations: {
                        total:
                            count(registrations.total),

                        pending:
                            count(registrations.pending),

                        confirmed:
                            count(registrations.confirmed),

                        completed:
                            count(registrations.completed),
                    },

                    payments: {
                        total:
                            count(paymentRecords.total),

                        testRecords:
                            count(
                                paymentRecords.test_records,
                            ),
                    },

                    verifiedLifetimeSpend: {
                        available: false,
                        amount: null,
                    },
                },
            };
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==========================================================
// CUSTOMER ORDER HISTORY
// ==========================================================

export async function listAdminCustomerOrders(
    customerId,
    options,
) {
    return withTransaction(
        async (transaction) => {
            await requireCustomer(
                customerId,
                transaction,
            );

            const totalRow =
                await transaction.queryOne(
                    `
                    SELECT COUNT(*) AS total

                    FROM orders

                    WHERE customer_id = ?
                    `,
                    [customerId],
                );

            const rows =
                await transaction.queryMany(
                    `
                    SELECT
                        o.id,
                        o.order_number,
                        o.status,
                        o.payment_status,
                        o.total_amount,
                        o.currency,
                        o.created_at,
                        o.updated_at,

                        (
                            SELECT COUNT(*)

                            FROM order_items oi

                            WHERE oi.order_id = o.id
                        ) AS item_count

                    FROM orders o

                    WHERE o.customer_id = ?

                    ORDER BY
                        o.created_at DESC,
                        o.id DESC

                    LIMIT ? OFFSET ?
                    `,
                    [
                        customerId,
                        options.limit,
                        options.offset,
                    ],
                );

            return paginate(
                rows.map((row) => ({
                    id: String(row.id),

                    orderNumber:
                        row.order_number,

                    status:
                        row.status,

                    paymentStatus:
                        row.payment_status,

                    totalAmount:
                        String(row.total_amount),

                    currency:
                        row.currency,

                    itemCount:
                        count(row.item_count),

                    createdAt:
                        row.created_at,

                    updatedAt:
                        row.updated_at,
                })),

                count(totalRow.total),
                options,
            );
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==========================================================
// CUSTOMER PAYMENT HISTORY
// ==========================================================

export async function listAdminCustomerPayments(
    customerId,
    options,
) {
    return withTransaction(
        async (transaction) => {
            await requireCustomer(
                customerId,
                transaction,
            );

            const joins = `
                LEFT JOIN orders o
                    ON o.id = p.order_id

                LEFT JOIN program_registrations pr
                    ON pr.id =
                        p.program_registration_id
            `;

            const where = `
                (
                    o.customer_id = ?
                    OR pr.customer_id = ?
                )
            `;

            const totalRow =
                await transaction.queryOne(
                    `
                    SELECT COUNT(*) AS total

                    FROM payments p

                    ${joins}

                    WHERE ${where}
                    `,
                    [
                        customerId,
                        customerId,
                    ],
                );

            const rows =
                await transaction.queryMany(
                    `
                    SELECT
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
                        o.order_number,
                        pr.registration_number

                    FROM payments p

                    ${joins}

                    WHERE ${where}

                    ORDER BY
                        p.created_at DESC,
                        p.id DESC

                    LIMIT ? OFFSET ?
                    `,
                    [
                        customerId,
                        customerId,
                        options.limit,
                        options.offset,
                    ],
                );

            return {
                ...paginate(
                    rows.map((row) => ({
                        id: String(row.id),

                        paymentReference:
                            row.payment_reference,

                        targetType:
                            row.order_id !== null
                                ? 'order'
                                : 'program_registration',

                        targetId:
                            String(
                                row.order_id
                                ?? row.program_registration_id,
                            ),

                        targetReference:
                            row.order_number
                            ?? row.registration_number,

                        method:
                            row.method,

                        amount:
                            String(row.amount),

                        currency:
                            row.currency,

                        status:
                            row.status,

                        isTest:
                            row.is_test === true
                            || row.is_test === 1
                            || row.is_test === '1',

                        settlementVerified: false,

                        completedAt:
                            row.completed_at ?? null,

                        createdAt:
                            row.created_at,
                    })),

                    count(totalRow.total),
                    options,
                ),

                verifiedRevenueAvailable: false,
            };
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==========================================================
// CUSTOMER PROGRAM REGISTRATIONS
// ==========================================================

export async function listAdminCustomerRegistrations(
    customerId,
    options,
) {
    return withTransaction(
        async (transaction) => {
            await requireCustomer(
                customerId,
                transaction,
            );

            const totalRow =
                await transaction.queryOne(
                    `
                    SELECT COUNT(*) AS total

                    FROM program_registrations

                    WHERE customer_id = ?
                    `,
                    [customerId],
                );

            const rows =
                await transaction.queryMany(
                    `
                    SELECT
                        pr.id,
                        pr.registration_number,
                        pr.program_id,
                        pr.amount,
                        pr.currency,
                        pr.status,
                        pr.payment_status,
                        pr.registered_at,
                        pr.updated_at,

                        p.title AS program_title,

                        p.status AS program_status

                    FROM program_registrations pr

                    INNER JOIN programs p
                        ON p.id = pr.program_id

                    WHERE pr.customer_id = ?

                    ORDER BY
                        pr.registered_at DESC,
                        pr.id DESC

                    LIMIT ? OFFSET ?
                    `,
                    [
                        customerId,
                        options.limit,
                        options.offset,
                    ],
                );

            return paginate(
                rows.map((row) => ({
                    id: String(row.id),

                    registrationNumber:
                        row.registration_number,

                    program: {
                        id: String(row.program_id),

                        title:
                            row.program_title,

                        status:
                            row.program_status,
                    },

                    amount:
                        String(row.amount),

                    currency:
                        row.currency,

                    status:
                        row.status,

                    paymentStatus:
                        row.payment_status,

                    registeredAt:
                        row.registered_at,

                    updatedAt:
                        row.updated_at,
                })),

                count(totalRow.total),
                options,
            );
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

// ==========================================================
// CUSTOMER ACCOUNT STATUS MANAGEMENT
// ==========================================================

export async function updateAdminCustomerStatus({
    customerId,
    status,
    expectedStatus,
}) {
    const allowedStatuses =
        Object.values(AUTH_CUSTOMER_STATUSES);

    if (
        !allowedStatuses.includes(status)
        || !allowedStatuses.includes(expectedStatus)
    ) {
        throw ApiError.badRequest(
            'Invalid customer status.',
            'CUSTOMER_STATUS_INVALID',
        );
    }

    return withTransaction(async (transaction) => {
        const customer = await lockCustomerById(
            transaction,
            customerId,
        );

        if (!customer) {
            throw customerNotFound();
        }

        if (customer.status !== expectedStatus) {
            throw ApiError.conflict(
                'Customer status has changed. Refresh and try again.',
                'CUSTOMER_STATUS_CONFLICT',
            );
        }

        if (customer.status === status) {
            return {
                customer: mapCustomer(customer),

                previousStatus:
                    customer.status,

                changed: false,

                sessionsInvalidated: false,
            };
        }

        const authVersion =
            Number(customer.auth_version);

        if (
            !Number.isSafeInteger(authVersion)
            || authVersion < 1
            || authVersion >= 4294967295
        ) {
            throw ApiError.conflict(
                'Customer authentication version cannot be incremented.',
                'CUSTOMER_AUTH_VERSION_EXHAUSTED',
            );
        }

        const result = await transaction.execute(
            `
            UPDATE customers

            SET
                status = ?,

                auth_version = auth_version + 1

            WHERE id = ?

                AND status = ?

                AND auth_version = ?
            `,
            [
                status,
                customerId,
                expectedStatus,
                authVersion,
            ],
        );

        if (result.affectedRows !== 1) {
            throw ApiError.conflict(
                'Customer status could not be updated.',
                'CUSTOMER_STATUS_CONFLICT',
            );
        }

        // Invalidate previously issued authentication codes.
        // Preserve the customer-first lock ordering.

        for (
            const purpose
            of Object.values(AUTH_CODE_PURPOSES)
        ) {
            await invalidateAuthenticationCodes(
                transaction,
                customerId,
                purpose,
            );
        }

        await invalidatePasswordResetTokens(
            transaction,
            customerId,
        );

        const updated = await requireCustomer(
            customerId,
            transaction,
        );

        if (
            updated.status !== status
            || Number(updated.auth_version)
                !== authVersion + 1
        ) {
            throw new ApiError(
                500,
                'Customer status verification failed.',
                {
                    code:
                        'CUSTOMER_STATUS_UPDATE_FAILED',
                },
            );
        }

        return {
            customer: mapCustomer(updated),

            previousStatus:
                customer.status,

            changed: true,

            sessionsInvalidated: true,

            sessionInvalidationMethod:
                'authentication_version',

            authenticationCodesInvalidated: true,

            passwordResetTokensInvalidated: true,
        };
    });
}
