import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

const REGISTRATION_FIELDS = `
    r.id,
    r.registration_number AS registrationNumber,
    r.program_id AS programId,
    r.customer_id AS customerId,
    r.amount,
    r.currency,
    r.status,
    r.payment_status AS paymentStatus,
    r.registered_at AS registeredAt,
    r.updated_at AS updatedAt,

    p.title AS programTitle,
    p.slug AS programSlug,
    p.status AS programStatus,
    p.capacity AS programCapacity,
    p.registration_open AS registrationOpen,
    p.delivery_format AS deliveryFormat,
    p.start_at AS programStartAt,
    p.end_at AS programEndAt,

    c.first_name AS firstName,
    c.last_name AS lastName,
    c.email AS email,
    c.status AS customerStatus
`;

const REGISTRATION_JOINS = `
    FROM program_registrations AS r
    INNER JOIN programs AS p
        ON p.id = r.program_id
    INNER JOIN customers AS c
        ON c.id = r.customer_id
`;

const SORT_OPTIONS = Object.freeze({
    newest: 'r.registered_at DESC, r.id DESC',
    oldest: 'r.registered_at ASC, r.id ASC',
    participant_asc:
        'c.first_name ASC, c.last_name ASC, r.id ASC',
    participant_desc:
        'c.first_name DESC, c.last_name DESC, r.id DESC',
});

function count(value) {
    const result = Number(value ?? 0);

    if (!Number.isSafeInteger(result) || result < 0) {
        throw new ApiError(
            500,
            'Registration count exceeds supported limits.',
            { code: 'REGISTRATION_COUNT_INVALID' },
        );
    }

    return result;
}

function mapRegistration(row) {
    if (!row) return null;

    return {
        id: String(row.id),
        registrationNumber: row.registrationNumber,
        amount: String(row.amount),
        currency: row.currency,
        status: row.status,
        paymentStatus: row.paymentStatus,
        registeredAt: row.registeredAt,
        updatedAt: row.updatedAt,

        customer: {
            id: String(row.customerId),
            firstName: row.firstName,
            lastName: row.lastName,
            fullName:
                `${row.firstName} ${row.lastName}`.trim(),
            email: row.email,
            status: row.customerStatus,
        },

        program: {
            id: String(row.programId),
            title: row.programTitle,
            slug: row.programSlug,
            status: row.programStatus,
            capacity: row.programCapacity === null
                ? null
                : count(row.programCapacity),
            registrationOpen:
                Number(row.registrationOpen) === 1,
            deliveryFormat: row.deliveryFormat,
            startAt: row.programStartAt,
            endAt: row.programEndAt,
        },
    };
}

function mapPayment(row) {
    return {
        id: String(row.id),
        paymentReference: row.paymentReference,
        method: row.method,
        amount: String(row.amount),
        currency: row.currency,
        status: row.status,
        isTest: Number(row.isTest) === 1,
        completedAt: row.completedAt,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    };
}

function buildFilters(input) {
    const clauses = [];
    const params = [];

    if (input.programId) {
        clauses.push('r.program_id = ?');
        params.push(input.programId);
    }

    if (input.customerId) {
        clauses.push('r.customer_id = ?');
        params.push(input.customerId);
    }

    if (input.status) {
        clauses.push('r.status = ?');
        params.push(input.status);
    }

    if (input.paymentStatus) {
        clauses.push('r.payment_status = ?');
        params.push(input.paymentStatus);
    }

    if (input.search) {
        const search = input.search;

        clauses.push(`
            (
                LOCATE(?, r.registration_number) > 0
                OR LOCATE(?, c.email) > 0
                OR LOCATE(
                    ?,
                    CONCAT(c.first_name, ' ', c.last_name)
                ) > 0
                OR LOCATE(?, p.title) > 0
            )
        `);

        params.push(search, search, search, search);
    }

    return {
        where: clauses.length
            ? `WHERE ${clauses.join(' AND ')}`
            : '',
        params,
    };
}

function pagination(total, page, limit) {
    return {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: page * limit < total,
        hasPreviousPage: page > 1,
    };
}

async function findRegistration(database, registrationId) {
    const row = await database.queryOne(
        `
            SELECT ${REGISTRATION_FIELDS}
            ${REGISTRATION_JOINS}
            WHERE r.id = ?
            LIMIT 1
        `,
        [registrationId],
    );

    return mapRegistration(row);
}

async function getCapacity(database, programId) {
    const row = await database.queryOne(
        `
            SELECT
                p.capacity,

                COUNT(
                    CASE WHEN r.status IN (
                        'pending',
                        'confirmed',
                        'completed'
                    ) THEN 1 END
                ) AS occupied,

                COUNT(
                    CASE WHEN r.status = 'pending'
                    THEN 1 END
                ) AS pending,

                COUNT(
                    CASE WHEN r.status = 'confirmed'
                    THEN 1 END
                ) AS confirmed,

                COUNT(
                    CASE WHEN r.status = 'completed'
                    THEN 1 END
                ) AS completed

            FROM programs AS p

            LEFT JOIN program_registrations AS r
                ON r.program_id = p.id

            WHERE p.id = ?

            GROUP BY p.id, p.capacity
        `,
        [programId],
    );

    if (!row) {
        throw ApiError.notFound(
            'Program not found.',
            'PROGRAM_NOT_FOUND',
        );
    }

    const capacity = row.capacity === null
        ? null
        : count(row.capacity);

    const occupied = count(row.occupied);

    return {
        capacity,
        occupied,
        pending: count(row.pending),
        confirmed: count(row.confirmed),
        completed: count(row.completed),
        remaining: capacity === null
            ? null
            : Math.max(0, capacity - occupied),
        isFull: capacity !== null && occupied >= capacity,
        isOverCapacity:
            capacity !== null && occupied > capacity,
    };
}

export async function getAdminRegistrationOverview(input) {
    const { where, params } = buildFilters(input);

    const row = await queryOne(
        `
            SELECT
                COUNT(*) AS total,

                COUNT(CASE WHEN r.status = 'pending'
                    THEN 1 END) AS pending,

                COUNT(CASE WHEN r.status = 'confirmed'
                    THEN 1 END) AS confirmed,

                COUNT(CASE WHEN r.status = 'completed'
                    THEN 1 END) AS completed,

                COUNT(CASE WHEN r.status = 'cancelled'
                    THEN 1 END) AS cancelled,

                COUNT(CASE WHEN r.payment_status = 'unpaid'
                    THEN 1 END) AS unpaid,

                COUNT(CASE WHEN r.payment_status = 'pending'
                    THEN 1 END) AS paymentPending,

                COUNT(CASE WHEN r.payment_status = 'paid'
                    THEN 1 END) AS recordedPaid,

                COUNT(CASE WHEN r.payment_status = 'failed'
                    THEN 1 END) AS paymentFailed,

                COUNT(CASE WHEN r.payment_status = 'refunded'
                    THEN 1 END) AS refunded,

                COUNT(CASE WHEN r.amount = 0
                    THEN 1 END) AS freeRegistrations

            ${REGISTRATION_JOINS}
            ${where}
        `,
        params,
    );

    const capacity = input.programId
        ? await getCapacity({ queryOne }, input.programId)
        : null;

    return {
        total: count(row.total),

        registrations: {
            pending: count(row.pending),
            confirmed: count(row.confirmed),
            completed: count(row.completed),
            cancelled: count(row.cancelled),
        },

        payments: {
            unpaid: count(row.unpaid),
            pending: count(row.paymentPending),
            recordedPaid: count(row.recordedPaid),
            failed: count(row.paymentFailed),
            refunded: count(row.refunded),
            liveSettlementAvailable: false,
        },

        freeRegistrations: count(row.freeRegistrations),
        capacity,
    };
}

export async function listAdminRegistrations(input) {
    const { where, params } = buildFilters(input);

    const orderBy = SORT_OPTIONS[input.sort];

    if (!orderBy) {
        throw ApiError.badRequest(
            'Invalid registration sorting.',
            'REGISTRATION_SORT_INVALID',
        );
    }

    const offset = (input.page - 1) * input.limit;

    const totalRow = await queryOne(
        `
            SELECT COUNT(*) AS total
            ${REGISTRATION_JOINS}
            ${where}
        `,
        params,
    );

    const rows = await queryMany(
        `
            SELECT ${REGISTRATION_FIELDS}
            ${REGISTRATION_JOINS}
            ${where}
            ORDER BY ${orderBy}
            LIMIT ? OFFSET ?
        `,
        [...params, input.limit, offset],
    );

    return {
        items: rows.map(mapRegistration),
        pagination: pagination(
            count(totalRow.total),
            input.page,
            input.limit,
        ),
    };
}

export async function getAdminRegistration(registrationId) {
    const registration = await findRegistration(
        { queryOne },
        registrationId,
    );

    if (!registration) {
        throw ApiError.notFound(
            'Registration not found.',
            'REGISTRATION_NOT_FOUND',
        );
    }

    const capacity = await getCapacity(
        { queryOne },
        registration.program.id,
    );

    return {
        ...registration,
        capacity,
    };
}

export async function listAdminRegistrationPayments(
    registrationId,
    input,
) {
    const registration = await findRegistration(
        { queryOne },
        registrationId,
    );

    if (!registration) {
        throw ApiError.notFound(
            'Registration not found.',
            'REGISTRATION_NOT_FOUND',
        );
    }

    const totalRow = await queryOne(
        `
            SELECT COUNT(*) AS total
            FROM payments
            WHERE program_registration_id = ?
              AND order_id IS NULL
        `,
        [registrationId],
    );

    const rows = await queryMany(
        `
            SELECT
                id,
                payment_reference AS paymentReference,
                method,
                amount,
                currency,
                status,
                is_test AS isTest,
                completed_at AS completedAt,
                created_at AS createdAt,
                updated_at AS updatedAt

            FROM payments

            WHERE program_registration_id = ?
              AND order_id IS NULL

            ORDER BY created_at DESC, id DESC

            LIMIT ? OFFSET ?
        `,
        [
            registrationId,
            input.limit,
            (input.page - 1) * input.limit,
        ],
    );

    return {
        registrationId,
        liveSettlementAvailable: false,
        items: rows.map(mapPayment),
        pagination: pagination(
            count(totalRow.total),
            input.page,
            input.limit,
        ),
    };
}

function conflict(message, code) {
    throw ApiError.conflict(message, code);
}

function assertNoUnresolvedPayments(registration, payments) {
    if (
        !['unpaid', 'failed'].includes(
            registration.payment_status,
        )
    ) {
        conflict(
            'Registration requires payment lifecycle review.',
            'REGISTRATION_PAYMENT_REVIEW_REQUIRED',
        );
    }

    const unsafe = payments.some(
        (payment) =>
            !['failed', 'cancelled'].includes(payment.status),
    );

    if (unsafe) {
        conflict(
            'Registration has unresolved payment records.',
            'REGISTRATION_PAYMENT_REVIEW_REQUIRED',
        );
    }
}

function assertFreeRegistration(registration, payments) {
    if (!/^0(?:\.0{1,2})?$/.test(String(registration.amount))) {
        throw new ApiError(
            503,
            'Paid registration management requires verified live settlement.',
            {
                code: 'REGISTRATION_SETTLEMENT_UNAVAILABLE',
            },
        );
    }

    assertNoUnresolvedPayments(registration, payments);
}

export async function transitionAdminRegistration(
    registrationId,
    targetStatus,
) {
    const allowedTargets = [
        'confirmed',
        'completed',
        'cancelled',
    ];

    if (!allowedTargets.includes(targetStatus)) {
        throw ApiError.badRequest(
            'Invalid registration action.',
            'REGISTRATION_ACTION_INVALID',
        );
    }

    return withTransaction(async (transaction) => {
        // Discover the parent before acquiring locks.

        const identity = await transaction.queryOne(
            `
                SELECT program_id
                FROM program_registrations
                WHERE id = ?
            `,
            [registrationId],
        );

        if (!identity) {
            throw ApiError.notFound(
                'Registration not found.',
                'REGISTRATION_NOT_FOUND',
            );
        }

        // Lock the program before the participant record.

        const program = await transaction.queryOne(
            `
                SELECT
                    id,
                    status,
                    capacity,

                    (
                        end_at IS NOT NULL
                        AND end_at <= UTC_TIMESTAMP()
                    ) AS has_ended

                FROM programs
                WHERE id = ?
                FOR UPDATE
            `,
            [String(identity.program_id)],
        );

        if (!program) {
            throw ApiError.notFound(
                'Program not found.',
                'PROGRAM_NOT_FOUND',
            );
        }

        const registration = await transaction.queryOne(
            `
                SELECT
                    id,
                    program_id,
                    customer_id,
                    amount,
                    currency,
                    status,
                    payment_status

                FROM program_registrations

                WHERE id = ?
                FOR UPDATE
            `,
            [registrationId],
        );

        if (
            !registration ||
            String(registration.program_id) !== String(program.id)
        ) {
            conflict(
                'Registration changed during processing.',
                'REGISTRATION_CONCURRENT_CHANGE',
            );
        }

        if (registration.status === targetStatus) {
            return {
                registration: await findRegistration(
                    transaction,
                    registrationId,
                ),
                changed: false,
            };
        }

        const payments = await transaction.queryMany(
            `
                SELECT id, status, is_test, method

                FROM payments

                WHERE program_registration_id = ?

                ORDER BY id ASC
                FOR UPDATE
            `,
            [registrationId],
        );

        if (targetStatus === 'confirmed') {
            if (registration.status !== 'pending') {
                conflict(
                    'Only pending registrations can be confirmed.',
                    'REGISTRATION_TRANSITION_INVALID',
                );
            }

            if (
                program.status !== 'published' ||
                Number(program.has_ended) === 1
            ) {
                conflict(
                    'Program is not eligible for confirmation.',
                    'PROGRAM_CONFIRMATION_UNAVAILABLE',
                );
            }

            assertFreeRegistration(registration, payments);

            const customer = await transaction.queryOne(
                `
                    SELECT status
                    FROM customers
                    WHERE id = ?
                    FOR UPDATE
                `,
                [String(registration.customer_id)],
            );

            if (!customer || customer.status !== 'active') {
                conflict(
                    'Customer account is not active.',
                    'REGISTRATION_CUSTOMER_INACTIVE',
                );
            }

            const capacity = await getCapacity(
                transaction,
                String(program.id),
            );

            // Pending participants already occupy a place.
            // Confirmation does not consume an extra place.

            if (capacity.isOverCapacity) {
                conflict(
                    'Program capacity has been exceeded.',
                    'PROGRAM_CAPACITY_EXCEEDED',
                );
            }
        }

        if (targetStatus === 'completed') {
            if (registration.status !== 'confirmed') {
                conflict(
                    'Only confirmed registrations can be completed.',
                    'REGISTRATION_TRANSITION_INVALID',
                );
            }

            if (program.status !== 'completed') {
                conflict(
                    'Program must be completed first.',
                    'PROGRAM_NOT_COMPLETED',
                );
            }

            assertFreeRegistration(registration, payments);
        }

        if (targetStatus === 'cancelled') {
            if (
                !['pending', 'confirmed'].includes(
                    registration.status,
                )
            ) {
                conflict(
                    'Registration cannot be cancelled.',
                    'REGISTRATION_TRANSITION_INVALID',
                );
            }

            assertNoUnresolvedPayments(registration, payments);
        }

        const result = await transaction.execute(
            `
                UPDATE program_registrations

                SET
                    status = ?,
                    updated_at = UTC_TIMESTAMP()

                WHERE id = ?
                  AND status = ?
            `,
            [
                targetStatus,
                registrationId,
                registration.status,
            ],
        );

        if (Number(result.affectedRows) !== 1) {
            conflict(
                'Registration status changed concurrently.',
                'REGISTRATION_CONCURRENT_CHANGE',
            );
        }

        return {
            registration: await findRegistration(
                transaction,
                registrationId,
            ),
            changed: true,
        };
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}
