import {
    queryOne,
    queryMany,
    withTransaction,
} from '../../../config/database.js';

import { ApiError } from '../../../utils/api-error.js';

import {
    generateSlug,
    generateUniqueSlug,
} from '../../../utils/slug.js';

import {
    mapProgramRow,
} from '../programs.repository.js';

const FIELD_MAP = Object.freeze({
    title: 'title',
    slug: 'slug',
    category: 'category',
    shortDescription: 'short_description',
    description: 'description',
    facilitator: 'facilitator',
    imageUrl: 'image_url',
    deliveryFormat: 'delivery_format',
    location: 'location',
    durationMinutes: 'duration_minutes',
    startAt: 'start_at',
    endAt: 'end_at',
    price: 'price',
    currency: 'currency',
    capacity: 'capacity',
    benefits: 'benefits',
    curriculum: 'curriculum',
    status: 'status',
    isFeatured: 'is_featured',
    registrationOpen: 'registration_open',
});

const SORT_OPTIONS = Object.freeze({
    newest: 'p.created_at DESC, p.id DESC',
    oldest: 'p.created_at ASC, p.id ASC',
    title_asc: 'p.title ASC, p.id ASC',
    title_desc: 'p.title DESC, p.id DESC',
    start_asc: 'p.start_at IS NULL, p.start_at ASC, p.id ASC',
    price_asc: 'p.price ASC, p.id ASC',
    price_desc: 'p.price DESC, p.id DESC',
});

const OCCUPIED_SLOTS = `
    (
        SELECT COUNT(*)
        FROM program_registrations r
        WHERE r.program_id = p.id
          AND r.status IN ('pending', 'confirmed', 'completed')
    )
`;

const SELECT_PROGRAM = `
    SELECT
        p.*,

        ${OCCUPIED_SLOTS} AS occupied_slots,

        CASE
            WHEN p.capacity IS NULL THEN NULL
            ELSE GREATEST(
                CAST(p.capacity AS SIGNED) - ${OCCUPIED_SLOTS},
                0
            )
        END AS remaining_slots,

        CASE
            WHEN p.status = 'published'
             AND p.registration_open = TRUE
             AND (p.start_at IS NULL OR p.start_at > UTC_TIMESTAMP())
             AND (p.end_at IS NULL OR p.end_at > UTC_TIMESTAMP())
             AND (
                 p.capacity IS NULL
                 OR ${OCCUPIED_SLOTS} < p.capacity
             )
            THEN TRUE
            ELSE FALSE
        END AS effective_registration_open,

        (
            SELECT COUNT(*)
            FROM program_registrations r
            WHERE r.program_id = p.id
        ) AS total_registrations,

        (
            SELECT COUNT(*)
            FROM program_registrations r
            WHERE r.program_id = p.id
              AND r.status = 'pending'
        ) AS pending_registrations,

        (
            SELECT COUNT(*)
            FROM program_registrations r
            WHERE r.program_id = p.id
              AND r.status = 'confirmed'
        ) AS confirmed_registrations,

        (
            SELECT COUNT(*)
            FROM program_registrations r
            WHERE r.program_id = p.id
              AND r.status = 'completed'
        ) AS completed_registrations,

        (
            SELECT COUNT(*)
            FROM program_registrations r
            WHERE r.program_id = p.id
              AND r.status = 'cancelled'
        ) AS cancelled_registrations

    FROM programs p
`;

function count(value) {
    const result = Number(value ?? 0);

    if (!Number.isSafeInteger(result) || result < 0) {
        throw new ApiError(
            500,
            'Invalid program statistics.',
            { code: 'INVALID_PROGRAM_STATISTICS' },
        );
    }

    return result;
}

function mapAdminProgram(row) {
    if (!row) {
        return null;
    }

    return {
        ...mapProgramRow(row),

        priceDecimal: String(row.price),

        registrationEnabled: Number(row.registration_open) === 1,

        registrations: {
            total: count(row.total_registrations),
            pending: count(row.pending_registrations),
            confirmed: count(row.confirmed_registrations),
            completed: count(row.completed_registrations),
            cancelled: count(row.cancelled_registrations),
        },
    };
}

function buildFilters(filters) {
    const conditions = [];
    const parameters = [];

    if (filters.search) {
        const escaped = filters.search.replace(
            /[!%_]/g,
            (character) => `!${character}`,
        );

        const search = `%${escaped}%`;

        conditions.push(`
            (
                p.title LIKE ? ESCAPE '!'
                OR p.slug LIKE ? ESCAPE '!'
                OR p.facilitator LIKE ? ESCAPE '!'
                OR p.category LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(search, search, search, search);
    }

    if (filters.status) {
        conditions.push('p.status = ?');
        parameters.push(filters.status);
    }

    if (filters.category) {
        conditions.push('p.category = ?');
        parameters.push(filters.category);
    }

    if (filters.deliveryFormat) {
        conditions.push('p.delivery_format = ?');
        parameters.push(filters.deliveryFormat);
    }

    if (filters.featured !== undefined) {
        conditions.push('p.is_featured = ?');
        parameters.push(filters.featured ? 1 : 0);
    }

    if (filters.registrationOpen !== undefined) {
        conditions.push('p.registration_open = ?');
        parameters.push(filters.registrationOpen ? 1 : 0);
    }

    return {
        where: conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '',
        parameters,
    };
}

export async function listAdminPrograms(filters) {
    const { where, parameters } = buildFilters(filters);

    const page = filters.page;
    const limit = filters.limit;
    const offset = (page - 1) * limit;

    const sort = SORT_OPTIONS[filters.sort] ?? SORT_OPTIONS.newest;

    const [rows, totals] = await Promise.all([
        queryMany(
            `
                ${SELECT_PROGRAM}
                ${where}
                ORDER BY ${sort}
                LIMIT ? OFFSET ?
            `,
            [...parameters, limit, offset],
        ),

        queryOne(
            `
                SELECT COUNT(*) AS total
                FROM programs p
                ${where}
            `,
            parameters,
        ),
    ]);

    const total = count(totals?.total);

    return {
        items: rows.map(mapAdminProgram),

        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPreviousPage: page > 1,
        },
    };
}

export async function getAdminProgram(programId, transaction = null) {
    const sql = `
        ${SELECT_PROGRAM}
        WHERE p.id = ?
    `;

    const row = transaction
        ? await transaction.queryOne(sql, [programId])
        : await queryOne(sql, [programId]);

    return mapAdminProgram(row);
}

export async function getAdminProgramsOverview() {
    const [programs, registrations] = await Promise.all([
        queryOne(`
            SELECT
                COUNT(*) AS total,
                SUM(status = 'draft') AS draft,
                SUM(status = 'published') AS published,
                SUM(status = 'coming_soon') AS comingSoon,
                SUM(status = 'completed') AS completed,
                SUM(status = 'cancelled') AS cancelled,
                SUM(status = 'archived') AS archived,
                SUM(is_featured = TRUE) AS featured,

                SUM(
                    status = 'published'
                    AND registration_open = TRUE
                    AND (
                        start_at IS NULL
                        OR start_at > UTC_TIMESTAMP()
                    )
                    AND (
                        end_at IS NULL
                        OR end_at > UTC_TIMESTAMP()
                    )
                    AND (
                        capacity IS NULL
                        OR ${OCCUPIED_SLOTS} < capacity
                    )
                ) AS registrationOpen

            FROM programs p
        `),

        queryOne(`
            SELECT
                COUNT(*) AS total,
                SUM(status = 'pending') AS pending,
                SUM(status = 'confirmed') AS confirmed,
                SUM(status = 'completed') AS completed,
                SUM(status = 'cancelled') AS cancelled
            FROM program_registrations
        `),
    ]);

    return {
        programs: Object.fromEntries(
            Object.entries(programs ?? {}).map(
                ([key, value]) => [key, count(value)],
            ),
        ),

        registrations: Object.fromEntries(
            Object.entries(registrations ?? {}).map(
                ([key, value]) => [key, count(value)],
            ),
        ),
    };
}

async function slugExists(transaction, slug, excludedId = null) {
    const row = await transaction.queryOne(
        `
            SELECT id
            FROM programs
            WHERE slug = ?
            ${excludedId === null ? '' : 'AND id <> ?'}
            LIMIT 1
        `,
        excludedId === null
            ? [slug]
            : [slug, excludedId],
    );

    return Boolean(row);
}

function serializeFields(input) {
    const entries = [];

    for (const [key, value] of Object.entries(input)) {
        const column = FIELD_MAP[key];

        if (!column) {
            throw new ApiError(
                500,
                'Unsupported program field.',
                { code: 'UNSUPPORTED_PROGRAM_FIELD' },
            );
        }

        let normalized = value;

        if (
            ['benefits', 'curriculum'].includes(key) &&
            value !== null
        ) {
            normalized = JSON.stringify(value);
        }

        if (typeof value === 'boolean') {
            normalized = value ? 1 : 0;
        }

        entries.push([column, normalized]);
    }

    return entries;
}

function assertSchedule(program) {
    if (
        program.start_at &&
        program.end_at &&
        String(program.end_at) < String(program.start_at)
    ) {
        throw ApiError.badRequest(
            'The end date cannot precede the start date.',
            'INVALID_PROGRAM_SCHEDULE',
        );
    }
}

function assertPublication(program) {
    if (!program.title || !program.slug || !program.description) {
        throw ApiError.badRequest(
            'A title, slug and description are required for publication.',
            'PROGRAM_PUBLICATION_REQUIREMENTS',
        );
    }

    if (
        ['in_person', 'hybrid'].includes(program.delivery_format) &&
        !program.location
    ) {
        throw ApiError.badRequest(
            'A location is required for this delivery format.',
            'PROGRAM_LOCATION_REQUIRED',
        );
    }

    assertSchedule(program);
}

async function getLockedProgram(transaction, programId) {
    const row = await transaction.queryOne(
        `
            SELECT *
            FROM programs
            WHERE id = ?
            FOR UPDATE
        `,
        [programId],
    );

    if (!row) {
        throw ApiError.notFound(
            'Program not found.',
            'PROGRAM_NOT_FOUND',
        );
    }

    return row;
}

async function getRegistrationCounts(transaction, programId) {
    const rows = await transaction.queryMany(
        `
            SELECT id, status, payment_status
            FROM program_registrations
            WHERE program_id = ?
            ORDER BY id ASC
            FOR UPDATE
        `,
        [programId],
    );

    return {
        total: rows.length,

        occupied: rows.filter(
            (row) => [
                'pending',
                'confirmed',
                'completed',
            ].includes(row.status),
        ).length,

        active: rows.filter(
            (row) => [
                'pending',
                'confirmed',
            ].includes(row.status),
        ).length,
    };
}

async function writeUpdate(transaction, programId, input) {
    const entries = serializeFields(input);

    if (entries.length === 0) {
        return getAdminProgram(programId, transaction);
    }

    await transaction.execute(
        `
            UPDATE programs
            SET ${entries.map(([column]) => `${column} = ?`).join(', ')}
            WHERE id = ?
        `,
        [
            ...entries.map(([, value]) => value),
            programId,
        ],
    );

    return getAdminProgram(programId, transaction);
}

export async function createAdminProgram(input) {
    return withTransaction(async (transaction) => {
        const data = {
            deliveryFormat: 'online',
            price: '0.00',
            currency: 'KES',

            ...input,

            status: 'draft',
            isFeatured: false,
            registrationOpen: false,
        };

        if (data.slug) {
            if (await slugExists(transaction, data.slug)) {
                throw ApiError.conflict(
                    'This program slug already exists.',
                    'PROGRAM_SLUG_EXISTS',
                );
            }
        } else {
            if (!generateSlug(data.title)) {
                throw ApiError.badRequest(
                    'Provide a valid program slug.',
                    'INVALID_PROGRAM_SLUG',
                );
            }

            data.slug = await generateUniqueSlug(
                data.title,
                (candidate) => slugExists(transaction, candidate),
            );
        }

        assertSchedule({
            start_at: data.startAt,
            end_at: data.endAt,
        });

        const entries = serializeFields(data);

        await transaction.execute(
            `
                INSERT INTO programs (
                    ${entries.map(([column]) => column).join(', ')}
                )
                VALUES (
                    ${entries.map(() => '?').join(', ')}
                )
            `,
            entries.map(([, value]) => value),
        );

        const inserted = await transaction.queryOne(`
            SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id
        `);

        return getAdminProgram(inserted.id, transaction);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function updateAdminProgram(programId, input) {
    return withTransaction(async (transaction) => {
        const current = await getLockedProgram(
            transaction,
            programId,
        );

        const registrations = await getRegistrationCounts(
            transaction,
            programId,
        );

        if (['completed', 'cancelled', 'archived'].includes(current.status)) {
            throw ApiError.conflict(
                'This program is not editable in its current status.',
                'PROGRAM_NOT_EDITABLE',
            );
        }

        if (
            input.slug &&
            input.slug !== current.slug &&
            await slugExists(transaction, input.slug, programId)
        ) {
            throw ApiError.conflict(
                'This program slug already exists.',
                'PROGRAM_SLUG_EXISTS',
            );
        }

        if (
            input.capacity !== undefined &&
            input.capacity !== null &&
            input.capacity < registrations.occupied
        ) {
            throw ApiError.conflict(
                'Capacity cannot be lower than occupied places.',
                'PROGRAM_CAPACITY_CONFLICT',
            );
        }

        if (registrations.active > 0) {
            const protectedFields = [
                'price',
                'currency',
                'startAt',
                'endAt',
                'deliveryFormat',
                'location',
            ];

            for (const field of protectedFields) {
                if (
                    input[field] !== undefined &&
                    String(input[field]) !== String(current[FIELD_MAP[field]])
                ) {
                    throw ApiError.conflict(
                        'Existing registrations prevent this program change.',
                        'PROGRAM_ACTIVE_REGISTRATIONS',
                    );
                }
            }
        }

        const merged = { ...current };

        for (const [column, value] of serializeFields(input)) {
            merged[column] = value;
        }

        assertSchedule(merged);

        if (current.status === 'published') {
            assertPublication(merged);
        }

        return writeUpdate(transaction, programId, input);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

const STATUS_TRANSITIONS = Object.freeze({
    draft: ['published', 'coming_soon', 'archived'],
    coming_soon: ['draft', 'published', 'cancelled', 'archived'],
    published: ['draft', 'completed', 'cancelled', 'archived'],
    completed: ['archived'],
    cancelled: ['archived'],
    archived: ['draft'],
});

export async function changeAdminProgramStatus(programId, status) {
    return withTransaction(async (transaction) => {
        const current = await getLockedProgram(
            transaction,
            programId,
        );

        if (current.status === status) {
            return getAdminProgram(programId, transaction);
        }

        if (!STATUS_TRANSITIONS[current.status]?.includes(status)) {
            throw ApiError.conflict(
                'This program status transition is not allowed.',
                'INVALID_PROGRAM_STATUS_TRANSITION',
            );
        }

        const registrations = await getRegistrationCounts(
            transaction,
            programId,
        );

        if (
            registrations.active > 0 &&
            ['draft', 'completed', 'cancelled', 'archived'].includes(status)
        ) {
            throw ApiError.conflict(
                'Resolve active registrations before changing this status.',
                'PROGRAM_ACTIVE_REGISTRATIONS',
            );
        }

        if (
            current.status === 'archived' &&
            status === 'draft' &&
            registrations.total > 0
        ) {
            throw ApiError.conflict(
                'Create a new program instead of reopening historical registrations.',
                'PROGRAM_HISTORY_PROTECTED',
            );
        }

        if (status === 'published') {
            assertPublication(current);
        }

        const updates = { status };

        if (status !== 'published') {
            updates.registrationOpen = false;
        }

        if (!['published', 'coming_soon'].includes(status)) {
            updates.isFeatured = false;
        }

        return writeUpdate(transaction, programId, updates);
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function changeAdminProgramFeatured(programId, isFeatured) {
    return withTransaction(async (transaction) => {
        const current = await getLockedProgram(
            transaction,
            programId,
        );

        if (
            isFeatured &&
            !['published', 'coming_soon'].includes(current.status)
        ) {
            throw ApiError.conflict(
                'Only published or upcoming programs can be featured.',
                'PROGRAM_NOT_FEATUREABLE',
            );
        }

        return writeUpdate(
            transaction,
            programId,
            { isFeatured },
        );
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}

export async function changeAdminProgramRegistration(
    programId,
    registrationOpen,
) {
    return withTransaction(async (transaction) => {
        const current = await getLockedProgram(
            transaction,
            programId,
        );

        if (registrationOpen) {
            if (current.status !== 'published') {
                throw ApiError.conflict(
                    'Only published programs can accept registrations.',
                    'PROGRAM_NOT_PUBLISHED',
                );
            }

            assertPublication(current);

            const timing = await transaction.queryOne(
                `
                    SELECT
                        (
                            start_at IS NOT NULL
                            AND start_at <= UTC_TIMESTAMP()
                        ) AS already_started,

                        (
                            end_at IS NOT NULL
                            AND end_at <= UTC_TIMESTAMP()
                        ) AS already_ended

                    FROM programs
                    WHERE id = ?
                `,
                [programId],
            );

            if (
                Number(timing.already_started) === 1 ||
                Number(timing.already_ended) === 1
            ) {
                throw ApiError.conflict(
                    'Registration cannot open for a program that has started or ended.',
                    'PROGRAM_REGISTRATION_PERIOD_ENDED',
                );
            }

            const registrations = await getRegistrationCounts(
                transaction,
                programId,
            );

            if (
                current.capacity !== null &&
                registrations.occupied >= Number(current.capacity)
            ) {
                throw ApiError.conflict(
                    'This program has reached its capacity.',
                    'PROGRAM_CAPACITY_REACHED',
                );
            }
        }

        return writeUpdate(
            transaction,
            programId,
            { registrationOpen },
        );
    }, {
        isolationLevel: 'READ COMMITTED',
    });
}
