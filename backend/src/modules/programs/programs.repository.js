import { randomUUID } from 'node:crypto';

import {
    execute,
    queryOne,
    withTransaction,
} from '../../config/database.js';

/* =========================================================
   SUE — PROGRAMS REPOSITORY

   File:
   src/modules/programs/programs.repository.js

   Database tables:
   - programs
   - program_registrations
   - customers
   - payments

   Responsibilities:
   - Public program catalogue
   - Program discovery and filtering
   - Program categories
   - Delivery formats
   - Program availability
   - Customer registrations
   - Capacity management
   - Registration cancellation
   - Registration payment retrieval
   - Sandbox payment persistence
   - Transaction management
========================================================= */

/* =========================================================
   REPOSITORY CONSTANTS
========================================================= */

export const PROGRAMS_REPOSITORY_LIMITS = Object.freeze({
    DEFAULT_PAGE: 1,

    DEFAULT_LIMIT: 9,

    MAX_LIMIT: 100,

    MAX_PAGE: 100000,

    DEFAULT_RELATED_LIMIT: 3,

    MAX_RELATED_LIMIT: 20,

    MAX_SEARCH_LENGTH: 200,

    MAX_UNSIGNED_BIGINT:
        '18446744073709551615',
});

export const PROGRAM_STATUSES = Object.freeze([
    'draft',
    'published',
    'coming_soon',
    'completed',
    'cancelled',
    'archived',
]);

export const PUBLIC_PROGRAM_STATUSES = Object.freeze([
    'published',
    'coming_soon',
    'completed',
]);

export const PROGRAM_REGISTRATION_STATUSES = Object.freeze([
    'pending',
    'confirmed',
    'cancelled',
    'completed',
]);

export const PROGRAM_PAYMENT_STATUSES = Object.freeze([
    'unpaid',
    'pending',
    'paid',
    'failed',
    'refunded',
]);

export const PROGRAM_DELIVERY_FORMATS = Object.freeze([
    'online',
    'in_person',
    'hybrid',
]);

export const PROGRAM_SORT_OPTIONS = Object.freeze([
    'featured',
    'newest',
    'upcoming',
    'price_asc',
    'price_desc',
    'title_asc',
    'title_desc',
    'duration_asc',
]);

/* =========================================================
   REPOSITORY ERROR
========================================================= */

export class ProgramsRepositoryError extends Error {
    constructor(
        message,
        code = 'PROGRAMS_REPOSITORY_ERROR',
        statusCode = 500,
        details = undefined,
    ) {
        super(message);

        this.name = 'ProgramsRepositoryError';

        this.code = code;

        this.status = statusCode;

        this.statusCode = statusCode;

        this.details = details;

        this.isOperational = statusCode < 500;

        Error.captureStackTrace?.(
            this,
            ProgramsRepositoryError,
        );
    }
}

/* =========================================================
   DATABASE QUERY INTERFACE
========================================================= */

const database = Object.freeze({
    execute,

    queryOne,
});

async function selectRows(
    sql,
    parameters = [],
    executor = database,
) {
    const rows = await executor.execute(
        sql,
        parameters,
    );

    if (!Array.isArray(rows)) {
        throw new ProgramsRepositoryError(
            'Expected a database result set.',

            'INVALID_PROGRAMS_DATABASE_RESULT',
        );
    }

    return rows;
}

/* =========================================================
   NORMALIZATION HELPERS
========================================================= */

function normalizeText(value) {
    if (
        typeof value !== 'string'
        && typeof value !== 'number'
        && typeof value !== 'bigint'
    ) {
        return '';
    }

    return String(value).trim();
}

function normalizeSlug(value) {
    return normalizeText(value)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '');
}

function normalizeId(value) {
    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        return null;
    }

    const id = normalizeText(value);

    if (!/^[1-9]\d{0,19}$/.test(id)) {
        return null;
    }

    if (
        BigInt(id)
        > BigInt(
            PROGRAMS_REPOSITORY_LIMITS.MAX_UNSIGNED_BIGINT,
        )
    ) {
        return null;
    }

    return id;
}

function requireId(
    value,
    field = 'id',
) {
    const id = normalizeId(value);

    if (!id) {
        throw new ProgramsRepositoryError(
            `Invalid ${field}.`,

            'INVALID_PROGRAM_IDENTIFIER',

            400,
        );
    }

    return id;
}

function normalizeNumber(
    value,
    fallback = null,
) {
    if (
        value === null
        || value === undefined
        || value === ''
        || typeof value === 'boolean'
    ) {
        return fallback;
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : fallback;
}

function normalizeInteger(
    value,
    fallback = null,
) {
    const number = normalizeNumber(value);

    if (
        number === null
        || !Number.isSafeInteger(number)
        || number < 0
    ) {
        return fallback;
    }

    return number;
}

function normalizeBoolean(value) {
    if (
        value === true
        || value === 1
        || value === '1'
        || value === 'true'
    ) {
        return true;
    }

    if (
        value === false
        || value === 0
        || value === '0'
        || value === 'false'
    ) {
        return false;
    }

    return null;
}

function normalizeDate(value) {
    if (!value) {
        return null;
    }

    let date;

    if (value instanceof Date) {
        date = value;
    } else {
        let text = normalizeText(value);

        if (
            /^\d{4}-\d{2}-\d{2}$/.test(text)
        ) {
            text += 'T00:00:00Z';
        } else if (
            /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text)
        ) {
            text = text.replace(' ', 'T') + 'Z';
        }

        date = new Date(text);
    }

    return Number.isFinite(date.getTime())
        ? date.toISOString()
        : null;
}

function normalizeJsonArray(value) {
    if (Buffer.isBuffer(value)) {
        value = value.toString('utf8');
    }

    if (typeof value === 'string') {
        try {
            value = JSON.parse(value);
        } catch {
            return [];
        }
    }

    return Array.isArray(value)
        ? value
        : [];
}

function escapeLike(value) {
    return normalizeText(value)
        .replace(/[!%_]/g, (character) =>
            `!${character}`,
        );
}

/* =========================================================
   PAGINATION
========================================================= */

function resolvePagination(filters = {}) {
    const page = normalizeInteger(
        filters.page,
        PROGRAMS_REPOSITORY_LIMITS.DEFAULT_PAGE,
    );

    const limit = normalizeInteger(
        filters.limit,
        PROGRAMS_REPOSITORY_LIMITS.DEFAULT_LIMIT,
    );

    if (
        page < 1
        || page > PROGRAMS_REPOSITORY_LIMITS.MAX_PAGE
        || limit < 1
        || limit > PROGRAMS_REPOSITORY_LIMITS.MAX_LIMIT
    ) {
        throw new ProgramsRepositoryError(
            'Invalid pagination parameters.',

            'INVALID_PROGRAM_PAGINATION',

            400,
        );
    }

    return {
        page,

        limit,

        offset: (page - 1) * limit,
    };
}

function createPagination(
    page,
    limit,
    total,
) {
    const totalPages = Math.ceil(
        total / limit,
    );

    return {
        page,

        limit,

        total,

        totalPages,

        hasNextPage:
            page < totalPages,

        hasPreviousPage:
            page > 1,
    };
}

/* =========================================================
   SQL — PUBLIC PROGRAM CONDITIONS

   Cancelled, draft and archived programs
   are excluded from the public catalogue.
========================================================= */

const PUBLIC_PROGRAM_CONDITION = `
    p.status IN (
        'published',
        'coming_soon',
        'completed'
    )
`;

/* =========================================================
   SQL — CAPACITY CALCULATION

   Pending, confirmed and completed registrations
   occupy a place.

   Cancelled registrations do not occupy a place.

   NULL capacity represents unlimited capacity.
========================================================= */

const OCCUPIED_SLOTS_SQL = `
    (
        SELECT COUNT(*)
        FROM program_registrations AS occupied
        WHERE occupied.program_id = p.id
          AND occupied.status IN (
              'pending',
              'confirmed',
              'completed'
          )
    )
`;

const REMAINING_SLOTS_SQL = `
    CASE
        WHEN p.capacity IS NULL THEN NULL
        ELSE GREATEST(
            CAST(p.capacity AS SIGNED)
            - CAST(${OCCUPIED_SLOTS_SQL} AS SIGNED),
            0
        )
    END
`;

/* =========================================================
   SQL — EFFECTIVE REGISTRATION AVAILABILITY

   A program must:
   - Be published
   - Have registration enabled
   - Not have started or ended
   - Have remaining capacity

   No registration deadline column exists.
   The start time is used as the registration cutoff.
========================================================= */

const REGISTRATION_OPEN_SQL = `
    (
        p.status = 'published'
        AND p.registration_open = TRUE
        AND (
            p.start_at IS NULL
            OR p.start_at > UTC_TIMESTAMP()
        )
        AND (
            p.end_at IS NULL
            OR p.end_at > UTC_TIMESTAMP()
        )
        AND (
            p.capacity IS NULL
            OR ${OCCUPIED_SLOTS_SQL} < p.capacity
        )
    )
`;

/* =========================================================
   SQL — PROGRAM SELECT FIELDS
========================================================= */

const PROGRAM_SELECT_FIELDS = `
    CAST(p.id AS CHAR) AS id,

    p.title,

    p.slug,

    p.category,

    p.short_description,

    p.description,

    p.facilitator,

    p.image_url,

    p.delivery_format,

    p.location,

    p.duration_minutes,

    p.start_at,

    p.end_at,

    CAST(p.price AS CHAR) AS price,

    p.currency,

    p.capacity,

    p.registration_open,

    p.is_featured,

    p.benefits,

    p.curriculum,

    p.status,

    p.created_at,

    p.updated_at,

    ${OCCUPIED_SLOTS_SQL}
        AS occupied_slots,

    ${REMAINING_SLOTS_SQL}
        AS remaining_slots,

    ${REGISTRATION_OPEN_SQL}
        AS effective_registration_open
`;

/* =========================================================
   SQL — PROGRAM SORT OPTIONS

   Only predefined SQL expressions are permitted.
========================================================= */

const PROGRAM_SORT_SQL = Object.freeze({
    featured: `
        p.is_featured DESC,
        p.created_at DESC,
        p.id DESC
    `,

    newest: `
        p.created_at DESC,
        p.id DESC
    `,

    upcoming: `
        CASE
            WHEN p.start_at >= UTC_TIMESTAMP()
                THEN 0
            ELSE 1
        END ASC,
        p.start_at IS NULL ASC,
        p.start_at ASC,
        p.id ASC
    `,

    price_asc: `
        p.price ASC,
        p.id ASC
    `,

    price_desc: `
        p.price DESC,
        p.id DESC
    `,

    title_asc: `
        p.title ASC,
        p.id ASC
    `,

    title_desc: `
        p.title DESC,
        p.id DESC
    `,

    duration_asc: `
        p.duration_minutes IS NULL ASC,
        p.duration_minutes ASC,
        p.id ASC
    `,
});

function resolveProgramSort(value) {
    const sort = normalizeText(value);

    return Object.hasOwn(
        PROGRAM_SORT_SQL,
        sort,
    )
        ? PROGRAM_SORT_SQL[sort]
        : PROGRAM_SORT_SQL.featured;
}

/* =========================================================
   DURATION FORMATTING
========================================================= */

function formatDuration(minutes) {
    const duration = normalizeInteger(minutes);

    if (duration === null) {
        return '';
    }

    if (duration === 0) {
        return '0 Minutes';
    }

    if (duration % 10080 === 0) {
        const weeks = duration / 10080;

        return `${weeks} ${weeks === 1 ? 'Week' : 'Weeks'
        }`;
    }

    if (duration % 1440 === 0) {
        const days = duration / 1440;

        return `${days} ${days === 1 ? 'Day' : 'Days'
        }`;
    }

    if (duration % 60 === 0) {
        const hours = duration / 60;

        return `${hours} ${hours === 1 ? 'Hour' : 'Hours'
        }`;
    }

    return `${duration} ${duration === 1 ? 'Minute' : 'Minutes'
    }`;
}

/* =========================================================
   DURATION FILTER NORMALIZATION

   Supports:
   - Numeric minutes
   - "60 minutes"
   - "2 hours"
   - "1 day"
   - "3 weeks"

   Does not assume that a program spanning
   several weeks necessarily has that many
   instructional minutes.
========================================================= */

function parseDurationFilter(value) {
    const text = normalizeText(value)
        .toLowerCase();

    if (!text) {
        return null;
    }

    const match = text.match(
        /^(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?|days?|weeks?)?$/,
    );

    if (!match) {
        throw new ProgramsRepositoryError(
            'Invalid program duration filter.',

            'INVALID_PROGRAM_DURATION',

            400,
        );
    }

    const amount = Number(match[1]);

    const unit = match[2] ?? 'minutes';

    let multiplier = 1;

    if (
        unit.startsWith('hour')
        || unit.startsWith('hr')
    ) {
        multiplier = 60;
    } else if (unit.startsWith('day')) {
        multiplier = 1440;
    } else if (unit.startsWith('week')) {
        multiplier = 10080;
    }

    const minutes = amount * multiplier;

    if (
        !Number.isSafeInteger(minutes)
        || minutes < 0
        || minutes > 4294967295
    ) {
        throw new ProgramsRepositoryError(
            'Invalid program duration.',

            'INVALID_PROGRAM_DURATION',

            400,
        );
    }

    return minutes;
}

/* =========================================================
   MAP PROGRAM DATABASE ROW
========================================================= */

export function mapProgramRow(row) {
    if (!row) {
        return null;
    }

    const price = normalizeNumber(row.price);

    const category = normalizeText(
        row.category,
    );

    const image = normalizeText(
        row.image_url,
    );

    const durationMinutes =
        normalizeInteger(
            row.duration_minutes,
        );

    const startDate = normalizeDate(
        row.start_at,
    );

    const endDate = normalizeDate(
        row.end_at,
    );

    const registrationOpen =
        normalizeBoolean(
            row.effective_registration_open,
        ) === true;

    return {
        id: String(row.id),

        title: row.title,

        slug: row.slug,

        category,

        categoryName: category,

        categorySlug:
            normalizeSlug(category),

        shortDescription:
            row.short_description ?? '',

        description:
            row.description ?? '',

        facilitator:
            row.facilitator ?? null,

        image,

        imageUrl: image,

        coverImage: image,

        deliveryFormat:
            row.delivery_format,

        location:
            row.location ?? null,

        durationMinutes,

        duration:
            formatDuration(durationMinutes),

        startAt: startDate,

        startDate,

        endAt: endDate,

        endDate,

        registrationDeadline: null,

        price,

        registrationFee: price,

        priceDecimal:
            String(row.price),

        currency:
            row.currency,

        capacity:
            normalizeInteger(row.capacity),

        occupiedSlots:
            normalizeInteger(
                row.occupied_slots,
                0,
            ),

        remainingSlots:
            normalizeInteger(
                row.remaining_slots,
            ),

        registrationEnabled:
            normalizeBoolean(
                row.registration_open,
            ) === true,

        registrationOpen,

        canRegister:
            registrationOpen,

        isFeatured:
            normalizeBoolean(
                row.is_featured,
            ) === true,

        benefits:
            normalizeJsonArray(
                row.benefits,
            ),

        curriculum:
            normalizeJsonArray(
                row.curriculum,
            ),

        objectives: [],

        requirements: [],

        schedule: [],

        minimumAge: null,

        guardianConsentRequired: null,

        status: row.status,

        createdAt:
            normalizeDate(row.created_at),

        updatedAt:
            normalizeDate(row.updated_at),
    };
}

/* =========================================================
   BUILD PROGRAM FILTERS
========================================================= */

export function buildProgramFilters(
    filters = {},
) {
    const conditions = [
        PUBLIC_PROGRAM_CONDITION,
    ];

    const parameters = [];

    /* -------------------------------------------------
       SEARCH
    ------------------------------------------------- */

    const search = normalizeText(
        filters.search,
    ).slice(
        0,
        PROGRAMS_REPOSITORY_LIMITS.MAX_SEARCH_LENGTH,
    );

    if (search) {
        const pattern = `%${escapeLike(search)}%`;

        conditions.push(`
            (
                p.title LIKE ? ESCAPE '!'
                OR p.category LIKE ? ESCAPE '!'
                OR p.short_description LIKE ? ESCAPE '!'
                OR p.description LIKE ? ESCAPE '!'
                OR p.facilitator LIKE ? ESCAPE '!'
                OR p.location LIKE ? ESCAPE '!'
            )
        `);

        parameters.push(
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
            pattern,
        );
    }

    /* -------------------------------------------------
       CATEGORY
    ------------------------------------------------- */

    const category = normalizeText(
        filters.category,
    );

    if (category) {
        conditions.push(`
            (
                p.category = ?
                OR TRIM(
                    BOTH '-' FROM REGEXP_REPLACE(
                        LOWER(TRIM(p.category)),
                        '[^[:alnum:]]+',
                        '-'
                    )
                ) = ?
            )
        `);

        parameters.push(
            category,
            normalizeSlug(category),
        );
    }

    /* -------------------------------------------------
       DELIVERY FORMAT
    ------------------------------------------------- */

    const deliveryFormat = normalizeText(
        filters.deliveryFormat,
    );

    if (deliveryFormat) {
        if (
            !PROGRAM_DELIVERY_FORMATS.includes(
                deliveryFormat,
            )
        ) {
            throw new ProgramsRepositoryError(
                'Invalid program delivery format.',

                'INVALID_DELIVERY_FORMAT',

                400,
            );
        }

        conditions.push(
            'p.delivery_format = ?',
        );

        parameters.push(deliveryFormat);
    }

    /* -------------------------------------------------
       LOCATION
    ------------------------------------------------- */

    const location = normalizeText(
        filters.location,
    );

    if (location) {
        conditions.push(
            "p.location LIKE ? ESCAPE '!'",
        );

        parameters.push(
            `%${escapeLike(location)}%`,
        );
    }

    /* -------------------------------------------------
       DURATION
    ------------------------------------------------- */

    if (
        filters.duration !== undefined
        && filters.duration !== null
        && filters.duration !== ''
    ) {
        const duration = parseDurationFilter(
            filters.duration,
        );

        if (duration !== null) {
            conditions.push(
                'p.duration_minutes = ?',
            );

            parameters.push(duration);
        }
    }

    /* -------------------------------------------------
       PRICE RANGE
    ------------------------------------------------- */

    const minPrice = normalizeNumber(
        filters.minPrice,
    );

    const maxPrice = normalizeNumber(
        filters.maxPrice,
    );

    if (
        (minPrice !== null && minPrice < 0)
        || (maxPrice !== null && maxPrice < 0)
        || (
            minPrice !== null
            && maxPrice !== null
            && minPrice > maxPrice
        )
    ) {
        throw new ProgramsRepositoryError(
            'Invalid program price range.',

            'INVALID_PRICE_RANGE',

            400,
        );
    }

    if (minPrice !== null) {
        conditions.push('p.price >= ?');

        parameters.push(minPrice);
    }

    if (maxPrice !== null) {
        conditions.push('p.price <= ?');

        parameters.push(maxPrice);
    }

    /* -------------------------------------------------
       FEATURED
    ------------------------------------------------- */

    const featured = normalizeBoolean(
        filters.featured,
    );

    if (featured !== null) {
        conditions.push(
            'p.is_featured = ?',
        );

        parameters.push(featured ? 1 : 0);
    }

    /* -------------------------------------------------
       REGISTRATION OPEN
    ------------------------------------------------- */

    const registrationOpen =
        normalizeBoolean(
            filters.registrationOpen,
        );

    if (registrationOpen !== null) {
        conditions.push(`
            ${REGISTRATION_OPEN_SQL} = ?
        `);

        parameters.push(
            registrationOpen ? 1 : 0,
        );
    }

    /* -------------------------------------------------
       UPCOMING
    ------------------------------------------------- */

    const upcoming = normalizeBoolean(
        filters.upcoming,
    );

    if (upcoming === true) {
        conditions.push(`
            p.start_at IS NOT NULL
            AND p.start_at > UTC_TIMESTAMP()
            AND p.status IN (
                'published',
                'coming_soon'
            )
        `);
    }

    if (upcoming === false) {
        conditions.push(`
            (
                p.start_at IS NULL
                OR p.start_at <= UTC_TIMESTAMP()
                OR p.status = 'completed'
            )
        `);
    }

    /* -------------------------------------------------
       FREE PROGRAMS
    ------------------------------------------------- */

    const free = normalizeBoolean(
        filters.free,
    );

    if (free === true) {
        conditions.push('p.price = 0');
    }

    if (free === false) {
        conditions.push('p.price > 0');
    }

    /* -------------------------------------------------
       INTERNAL PROGRAM EXCLUSION
    ------------------------------------------------- */

    if (
        filters.excludeId !== undefined
        && filters.excludeId !== null
    ) {
        const excludeId = requireId(
            filters.excludeId,
            'excluded program ID',
        );

        conditions.push('p.id <> ?');

        parameters.push(excludeId);
    }

    return {
        whereClause:
            `WHERE ${conditions.join(' AND ')}`,

        parameters,
    };
}

/* =========================================================
   LIST PUBLIC PROGRAMS
========================================================= */

export async function listPrograms(
    filters = {},
) {
    const {
        limit,
        offset,
    } = resolvePagination(filters);

    const {
        whereClause,
        parameters,
    } = buildProgramFilters(filters);

    const orderBy = resolveProgramSort(
        filters.sort,
    );

    const rows = await selectRows(
        `
            SELECT
                ${PROGRAM_SELECT_FIELDS}
            FROM programs AS p
            ${whereClause}
            ORDER BY ${orderBy}
            LIMIT ? OFFSET ?
        `,

        [
            ...parameters,
            limit,
            offset,
        ],
    );

    return rows.map(mapProgramRow);
}

/* =========================================================
   COUNT PUBLIC PROGRAMS
========================================================= */

export async function countPrograms(
    filters = {},
) {
    const {
        whereClause,
        parameters,
    } = buildProgramFilters(filters);

    const row = await queryOne(
        `
            SELECT COUNT(*) AS total
            FROM programs AS p
            ${whereClause}
        `,

        parameters,
    );

    return normalizeInteger(
        row?.total,
        0,
    );
}

/* =========================================================
   LIST PROGRAMS WITH PAGINATION
========================================================= */

export async function listProgramsWithPagination(
    filters = {},
) {
    const {
        page,
        limit,
        offset,
    } = resolvePagination(filters);

    const {
        whereClause,
        parameters,
    } = buildProgramFilters(filters);

    const orderBy = resolveProgramSort(
        filters.sort,
    );

    return withTransaction(
        async (transaction) => {
            const count = await transaction.queryOne(
                `
                    SELECT COUNT(*) AS total
                    FROM programs AS p
                    ${whereClause}
                `,

                parameters,
            );

            const rows = await selectRows(
                `
                    SELECT
                        ${PROGRAM_SELECT_FIELDS}
                    FROM programs AS p
                    ${whereClause}
                    ORDER BY ${orderBy}
                    LIMIT ? OFFSET ?
                `,

                [
                    ...parameters,
                    limit,
                    offset,
                ],

                transaction,
            );

            const total = normalizeInteger(
                count?.total,
                0,
            );

            return {
                items:
                    rows.map(mapProgramRow),

                pagination:
                    createPagination(
                        page,
                        limit,
                        total,
                    ),
            };
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

/* =========================================================
   FIND PUBLIC PROGRAM BY SLUG
========================================================= */

export async function findProgramBySlug(
    slug,
) {
    const identifier = normalizeText(slug);

    if (!identifier) {
        return null;
    }

    const row = await queryOne(
        `
            SELECT
                ${PROGRAM_SELECT_FIELDS}
            FROM programs AS p
            WHERE p.slug = ?
              AND ${PUBLIC_PROGRAM_CONDITION}
            LIMIT 1
        `,

        [identifier],
    );

    return mapProgramRow(row);
}

/* =========================================================
   FIND PUBLIC PROGRAM BY ID
========================================================= */

export async function findProgramById(id) {
    const programId = normalizeId(id);

    if (!programId) {
        return null;
    }

    const row = await queryOne(
        `
            SELECT
                ${PROGRAM_SELECT_FIELDS}
            FROM programs AS p
            WHERE p.id = ?
              AND ${PUBLIC_PROGRAM_CONDITION}
            LIMIT 1
        `,

        [programId],
    );

    return mapProgramRow(row);
}

/* =========================================================
   FIND PROGRAM BY ID — INTERNAL

   Includes non-public program statuses.

   Must not be exposed directly through
   public program endpoints.
========================================================= */

async function findProgramByIdInternal(
    id,
    executor = database,
) {
    const programId = requireId(
        id,
        'program ID',
    );

    const row = await executor.queryOne(
        `
            SELECT
                ${PROGRAM_SELECT_FIELDS}
            FROM programs AS p
            WHERE p.id = ?
            LIMIT 1
        `,

        [programId],
    );

    return mapProgramRow(row);
}

/* =========================================================
   LIST PROGRAM CATEGORIES

   Categories are derived from the programs
   table because no program_categories
   table currently exists.
========================================================= */

export async function listProgramCategories() {
    const rows = await selectRows(
        `
            SELECT
                TRIM(p.category) AS name,
                COUNT(*) AS program_count
            FROM programs AS p
            WHERE ${PUBLIC_PROGRAM_CONDITION}
              AND p.category IS NOT NULL
              AND TRIM(p.category) <> ''
            GROUP BY TRIM(p.category)
            ORDER BY name ASC
        `,
    );

    return rows.map((row) => {
        const name = normalizeText(
            row.name,
        );

        const slug = normalizeSlug(name);

        const count = normalizeInteger(
            row.program_count,
            0,
        );

        return {
            id: slug,

            name,

            label: name,

            slug,

            value: slug,

            count,

            programCount: count,
        };
    });
}

/* =========================================================
   LIST PROGRAM DELIVERY FORMATS

   These values match the existing SQL ENUM.
========================================================= */

export async function listProgramDeliveryFormats() {
    const labels = {
        online: 'Online',

        in_person: 'In Person',

        hybrid: 'Hybrid',
    };

    const rows = await selectRows(
        `
            SELECT
                p.delivery_format,
                COUNT(*) AS program_count
            FROM programs AS p
            WHERE ${PUBLIC_PROGRAM_CONDITION}
            GROUP BY p.delivery_format
        `,
    );

    const counts = new Map(
        rows.map((row) => [
            row.delivery_format,

            normalizeInteger(
                row.program_count,
                0,
            ),
        ]),
    );

    return PROGRAM_DELIVERY_FORMATS.map(
        (value) => ({
            id: value,

            value,

            slug: value,

            name: labels[value],

            label: labels[value],

            count:
                counts.get(value) ?? 0,

            programCount:
                counts.get(value) ?? 0,
        }),
    );
}

/* =========================================================
   FIND RELATED PROGRAMS
========================================================= */

export async function findRelatedPrograms(
    programId,
    limit =
    PROGRAMS_REPOSITORY_LIMITS.DEFAULT_RELATED_LIMIT,
) {
    const id = requireId(
        programId,
        'program ID',
    );

    const maximum = normalizeInteger(limit);

    if (
        maximum === null
        || maximum < 1
        || maximum
        > PROGRAMS_REPOSITORY_LIMITS.MAX_RELATED_LIMIT
    ) {
        throw new ProgramsRepositoryError(
            'Invalid related programs limit.',

            'INVALID_RELATED_PROGRAM_LIMIT',

            400,
        );
    }

    const source = await findProgramById(id);

    if (!source) {
        return [];
    }

    const rows = await selectRows(
        `
            SELECT
                ${PROGRAM_SELECT_FIELDS}
            FROM programs AS p
            WHERE ${PUBLIC_PROGRAM_CONDITION}
              AND p.id <> ?
            ORDER BY
                CASE
                    WHEN p.category = ?
                        THEN 1
                    ELSE 0
                END DESC,
                CASE
                    WHEN p.delivery_format = ?
                        THEN 1
                    ELSE 0
                END DESC,
                p.is_featured DESC,
                p.created_at DESC,
                p.id DESC
            LIMIT ?
        `,

        [
            id,
            source.category || null,
            source.deliveryFormat,
            maximum,
        ],
    );

    return rows.map(mapProgramRow);
}

/* =========================================================
   FEATURED PROGRAMS
========================================================= */

export async function listFeaturedPrograms(
    limit = 6,
    filters = {},
) {
    return listPrograms({
        ...filters,

        page: 1,

        limit,

        featured: true,

        sort: 'featured',
    });
}

/* =========================================================
   UPCOMING PROGRAMS
========================================================= */

export async function listUpcomingPrograms(
    limit = 6,
    filters = {},
) {
    return listPrograms({
        ...filters,

        page: 1,

        limit,

        upcoming: true,

        sort: 'upcoming',
    });
}

/* =========================================================
   SEARCH PROGRAMS
========================================================= */

export async function searchPrograms(
    search,
    filters = {},
) {
    return listProgramsWithPagination({
        ...filters,

        search,
    });
}

/* =========================================================
   PROGRAMS BY CATEGORY
========================================================= */

export async function listProgramsByCategory(
    category,
    filters = {},
) {
    return listProgramsWithPagination({
        ...filters,

        category,
    });
}

/* =========================================================
   PROGRAMS BY DELIVERY FORMAT
========================================================= */

export async function listProgramsByDeliveryFormat(
    deliveryFormat,
    filters = {},
) {
    return listProgramsWithPagination({
        ...filters,

        deliveryFormat,
    });
}

/* =========================================================
   PROGRAM AVAILABILITY REASON
========================================================= */

function getAvailabilityReason(program) {
    if (program.status !== 'published') {
        return 'PROGRAM_NOT_OPEN';
    }

    if (!program.registrationEnabled) {
        return 'REGISTRATION_CLOSED';
    }

    if (
        program.endAt
        && Date.parse(program.endAt) <= Date.now()
    ) {
        return 'PROGRAM_ENDED';
    }

    if (
        program.startAt
        && Date.parse(program.startAt) <= Date.now()
    ) {
        return 'PROGRAM_STARTED';
    }

    if (
        program.remainingSlots !== null
        && program.remainingSlots <= 0
    ) {
        return 'PROGRAM_FULL';
    }

    return program.canRegister
        ? null
        : 'REGISTRATION_UNAVAILABLE';
}

/* =========================================================
   MAP PROGRAM AVAILABILITY
========================================================= */

function mapProgramAvailability(program) {
    if (!program) {
        return null;
    }

    return {
        programId:
            program.id,

        slug:
            program.slug,

        status:
            program.status,

        canRegister:
            program.canRegister,

        registrationOpen:
            program.registrationOpen,

        isOpen:
            program.canRegister,

        capacity:
            program.capacity,

        occupiedSlots:
            program.occupiedSlots,

        remainingSlots:
            program.remainingSlots,

        registrationDeadline: null,

        price:
            program.price,

        registrationFee:
            program.price,

        currency:
            program.currency,

        minimumAge: null,

        guardianConsentRequired: null,

        reason:
            getAvailabilityReason(program),
    };
}

/* =========================================================
   GET PROGRAM AVAILABILITY BY SLUG
========================================================= */

export async function getProgramAvailability(
    slug,
) {
    const program = await findProgramBySlug(
        slug,
    );

    return mapProgramAvailability(program);
}

/* =========================================================
   GET PROGRAM AVAILABILITY BY ID
========================================================= */

export async function getProgramAvailabilityById(
    id,
) {
    const program = await findProgramById(id);

    return mapProgramAvailability(program);
}

/* =========================================================
   SQL — REGISTRATION SELECT FIELDS
========================================================= */

const REGISTRATION_SELECT_FIELDS = `
    CAST(r.id AS CHAR) AS id,

    r.registration_number,

    CAST(r.program_id AS CHAR) AS program_id,

    CAST(r.customer_id AS CHAR) AS customer_id,

    CAST(r.amount AS CHAR) AS amount,

    r.currency,

    r.status,

    r.payment_status,

    r.registered_at,

    r.updated_at,

    p.title AS program_title,

    p.slug AS program_slug,

    p.status AS program_status,

    p.image_url AS program_image_url,

    p.delivery_format AS program_delivery_format,

    p.start_at AS program_start_at,

    p.end_at AS program_end_at
`;

const REGISTRATION_FROM_SQL = `
    FROM program_registrations AS r
    INNER JOIN programs AS p
        ON p.id = r.program_id
`;

/* =========================================================
   MAP REGISTRATION ROW
========================================================= */

export function mapRegistrationRow(row) {
    if (!row) {
        return null;
    }

    const amount = normalizeNumber(
        row.amount,
    );

    return {
        id:
            String(row.id),

        reference:
            row.registration_number,

        registrationNumber:
            row.registration_number,

        programId:
            String(row.program_id),

        customerId:
            String(row.customer_id),

        programSlug:
            row.program_slug,

        programTitle:
            row.program_title,

        programImage:
            row.program_image_url ?? '',

        programDeliveryFormat:
            row.program_delivery_format,

        programStatus:
            row.program_status,

        programStartDate:
            normalizeDate(
                row.program_start_at,
            ),

        programEndDate:
            normalizeDate(
                row.program_end_at,
            ),

        amount,

        amountDecimal:
            String(row.amount),

        currency:
            row.currency,

        status:
            row.status,

        paymentStatus:
            row.payment_status,

        paymentRequired:
            amount > 0
            && ['unpaid', 'failed'].includes(
                row.payment_status,
            )
            && row.status === 'pending',

        canCancel:
            ['pending', 'confirmed'].includes(
                row.status,
            )
            && ['unpaid', 'failed'].includes(
                row.payment_status,
            )
            && (
                !row.program_start_at
                || Date.parse(
                    normalizeDate(
                        row.program_start_at,
                    ),
                ) > Date.now()
            )
            && (
                !row.program_end_at
                || Date.parse(
                    normalizeDate(
                        row.program_end_at,
                    ),
                ) > Date.now()
            ),

        cancellationDeadline: null,

        cancellationReason: null,

        eligibilityStatus: null,

        attendanceStatus: null,

        registeredAt:
            normalizeDate(
                row.registered_at,
            ),

        confirmedAt: null,

        cancelledAt: null,

        completedAt: null,

        updatedAt:
            normalizeDate(
                row.updated_at,
            ),
    };
}

/* =========================================================
   REGISTRATION IDENTIFIER CONDITION

   Supports database ID or registration number.

   Always scope customer-facing registration
   lookups to the authenticated customer ID.
========================================================= */

function buildRegistrationIdentifier(
    identifier,
) {
    const text = normalizeText(identifier);

    if (
        !text
        || text.length > 50
    ) {
        throw new ProgramsRepositoryError(
            'Invalid registration identifier.',

            'INVALID_REGISTRATION_IDENTIFIER',

            400,
        );
    }

    const id = normalizeId(text);

    if (id) {
        return {
            condition: 'r.id = ?',

            parameter: id,
        };
    }

    return {
        condition:
            'r.registration_number = ?',

        parameter: text,
    };
}

/* =========================================================
   FIND CUSTOMER REGISTRATION
========================================================= */

export async function findCustomerRegistration(
    identifier,
    customerId,
    executor = database,
) {
    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    const {
        condition,
        parameter,
    } = buildRegistrationIdentifier(
        identifier,
    );

    const row = await executor.queryOne(
        `
            SELECT
                ${REGISTRATION_SELECT_FIELDS}
            ${REGISTRATION_FROM_SQL}
            WHERE ${condition}
              AND r.customer_id = ?
            LIMIT 1
        `,

        [
            parameter,
            ownerId,
        ],
    );

    return mapRegistrationRow(row);
}

/* =========================================================
   FIND REGISTRATION BY PROGRAM AND CUSTOMER
========================================================= */

export async function findRegistrationByProgramAndCustomer(
    programId,
    customerId,
    executor = database,
) {
    const id = requireId(
        programId,
        'program ID',
    );

    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    const row = await executor.queryOne(
        `
            SELECT
                ${REGISTRATION_SELECT_FIELDS}
            ${REGISTRATION_FROM_SQL}
            WHERE r.program_id = ?
              AND r.customer_id = ?
            LIMIT 1
        `,

        [
            id,
            ownerId,
        ],
    );

    return mapRegistrationRow(row);
}

/* =========================================================
   BUILD CUSTOMER REGISTRATION FILTERS
========================================================= */

function buildRegistrationFilters(
    customerId,
    filters = {},
) {
    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    const conditions = [
        'r.customer_id = ?',
    ];

    const parameters = [
        ownerId,
    ];

    const status = normalizeText(
        filters.status,
    );

    if (status) {
        if (
            !PROGRAM_REGISTRATION_STATUSES.includes(
                status,
            )
        ) {
            throw new ProgramsRepositoryError(
                'Invalid registration status.',

                'INVALID_REGISTRATION_STATUS',

                400,
            );
        }

        conditions.push('r.status = ?');

        parameters.push(status);
    }

    const paymentStatus = normalizeText(
        filters.paymentStatus,
    );

    if (paymentStatus) {
        if (
            !PROGRAM_PAYMENT_STATUSES.includes(
                paymentStatus,
            )
        ) {
            throw new ProgramsRepositoryError(
                'Invalid registration payment status.',

                'INVALID_PROGRAM_PAYMENT_STATUS',

                400,
            );
        }

        conditions.push(
            'r.payment_status = ?',
        );

        parameters.push(paymentStatus);
    }

    if (filters.programId) {
        conditions.push(
            'r.program_id = ?',
        );

        parameters.push(
            requireId(
                filters.programId,
                'program ID',
            ),
        );
    }

    return {
        whereClause:
            `WHERE ${conditions.join(' AND ')}`,

        parameters,
    };
}

/* =========================================================
   LIST CUSTOMER REGISTRATIONS
========================================================= */

export async function listCustomerRegistrations(
    customerId,
    filters = {},
) {
    const {
        limit,
        offset,
    } = resolvePagination(filters);

    const {
        whereClause,
        parameters,
    } = buildRegistrationFilters(
        customerId,
        filters,
    );

    const rows = await selectRows(
        `
            SELECT
                ${REGISTRATION_SELECT_FIELDS}
            ${REGISTRATION_FROM_SQL}
            ${whereClause}
            ORDER BY
                r.registered_at DESC,
                r.id DESC
            LIMIT ? OFFSET ?
        `,

        [
            ...parameters,
            limit,
            offset,
        ],
    );

    return rows.map(mapRegistrationRow);
}

/* =========================================================
   COUNT CUSTOMER REGISTRATIONS
========================================================= */

export async function countCustomerRegistrations(
    customerId,
    filters = {},
) {
    const {
        whereClause,
        parameters,
    } = buildRegistrationFilters(
        customerId,
        filters,
    );

    const row = await queryOne(
        `
            SELECT COUNT(*) AS total
            FROM program_registrations AS r
            ${whereClause}
        `,

        parameters,
    );

    return normalizeInteger(
        row?.total,
        0,
    );
}

/* =========================================================
   LIST CUSTOMER REGISTRATIONS WITH PAGINATION
========================================================= */

export async function listCustomerRegistrationsWithPagination(
    customerId,
    filters = {},
) {
    const {
        page,
        limit,
        offset,
    } = resolvePagination(filters);

    const {
        whereClause,
        parameters,
    } = buildRegistrationFilters(
        customerId,
        filters,
    );

    return withTransaction(
        async (transaction) => {
            const count = await transaction.queryOne(
                `
                    SELECT COUNT(*) AS total
                    FROM program_registrations AS r
                    ${whereClause}
                `,

                parameters,
            );

            const rows = await selectRows(
                `
                    SELECT
                        ${REGISTRATION_SELECT_FIELDS}
                    ${REGISTRATION_FROM_SQL}
                    ${whereClause}
                    ORDER BY
                        r.registered_at DESC,
                        r.id DESC
                    LIMIT ? OFFSET ?
                `,

                [
                    ...parameters,
                    limit,
                    offset,
                ],

                transaction,
            );

            return {
                items:
                    rows.map(
                        mapRegistrationRow,
                    ),

                pagination:
                    createPagination(
                        page,
                        limit,

                        normalizeInteger(
                            count?.total,
                            0,
                        ),
                    ),
            };
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

/* =========================================================
   REGISTRATION NUMBER GENERATOR
========================================================= */

export function generateRegistrationNumber() {
    const date = new Date()
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');

    const unique = randomUUID()
        .replace(/-/g, '')
        .toUpperCase();

    return `SUEPR-${date}-${unique}`;
}

/* =========================================================
   LOCK PROGRAM ROW

   All capacity-changing operations must lock
   the parent program before modifying its
   registrations.
========================================================= */

async function lockProgramById(
    transaction,
    programId,
) {
    return transaction.queryOne(
        `
            SELECT
                CAST(id AS CHAR) AS id
            FROM programs
            WHERE id = ?
            FOR UPDATE
        `,

        [programId],
    );
}

async function lockProgramBySlug(
    transaction,
    slug,
) {
    return transaction.queryOne(
        `
            SELECT
                CAST(id AS CHAR) AS id
            FROM programs
            WHERE slug = ?
            FOR UPDATE
        `,

        [slug],
    );
}

/* =========================================================
   LOCK CUSTOMER REGISTRATION

   The parent program must already be locked.
========================================================= */

async function lockRegistration(
    transaction,
    registrationId,
    customerId,
) {
    return transaction.queryOne(
        `
            SELECT
                CAST(id AS CHAR) AS id,

                CAST(program_id AS CHAR)
                    AS program_id,

                CAST(customer_id AS CHAR)
                    AS customer_id,

                registration_number,

                CAST(amount AS CHAR)
                    AS amount,

                currency,

                status,

                payment_status
            FROM program_registrations
            WHERE id = ?
              AND customer_id = ?
            FOR UPDATE
        `,

        [
            registrationId,
            customerId,
        ],
    );
}

/* =========================================================
   ASSERT ACTIVE CUSTOMER
========================================================= */

async function assertActiveCustomer(
    transaction,
    customerId,
) {
    const customer = await transaction.queryOne(
        `
            SELECT
                CAST(id AS CHAR) AS id,
                status
            FROM customers
            WHERE id = ?
            FOR UPDATE
        `,

        [customerId],
    );

    if (
        !customer
        || customer.status !== 'active'
    ) {
        throw new ProgramsRepositoryError(
            'An active customer account is required.',

            'CUSTOMER_ACCOUNT_UNAVAILABLE',

            403,
        );
    }

    return customer;
}

/* =========================================================
   CREATE PROGRAM REGISTRATION

   Transaction workflow:
   1. Validate the customer.
   2. Lock the program row.
   3. Check for an existing registration.
   4. Recalculate availability.
   5. Use the database program price.
   6. Insert the registration.
   7. Return the customer-owned registration.

   Registration status:
   - Free program: confirmed
   - Paid program: pending

   Payment status:
   - Free program: paid
   - Paid program: unpaid

   No real payment is created by this function.
========================================================= */

export async function createProgramRegistration({
    programId = null,

    programSlug = null,

    customerId,
} = {}) {
    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    const id =
        programId !== null
            ? requireId(
                programId,
                'program ID',
            )
            : null;

    const slug = normalizeText(
        programSlug,
    );

    if (
        (!id && !slug)
        || (id && slug)
    ) {
        throw new ProgramsRepositoryError(
            'Provide either a program ID or program slug.',

            'INVALID_PROGRAM_IDENTIFIER',

            400,
        );
    }

    return withTransaction(
        async (transaction) => {
            await assertActiveCustomer(
                transaction,
                ownerId,
            );

            const lockedProgram = id
                ? await lockProgramById(
                    transaction,
                    id,
                )
                : await lockProgramBySlug(
                    transaction,
                    slug,
                );

            if (!lockedProgram) {
                throw new ProgramsRepositoryError(
                    'Program not found.',

                    'PROGRAM_NOT_FOUND',

                    404,
                );
            }

            const program =
                await findProgramByIdInternal(
                    lockedProgram.id,

                    transaction,
                );

            if (
                !program
                || !PUBLIC_PROGRAM_STATUSES.includes(
                    program.status,
                )
            ) {
                throw new ProgramsRepositoryError(
                    'Program not found.',

                    'PROGRAM_NOT_FOUND',

                    404,
                );
            }

            const existing =
                await findRegistrationByProgramAndCustomer(
                    program.id,

                    ownerId,

                    transaction,
                );

            if (existing) {
                throw new ProgramsRepositoryError(
                    'A registration already exists for this program.',

                    'PROGRAM_ALREADY_REGISTERED',

                    409,

                    {
                        registrationId:
                            existing.id,

                        status:
                            existing.status,
                    },
                );
            }

            if (!program.canRegister) {
                throw new ProgramsRepositoryError(
                    'Registration for this program is unavailable.',

                    getAvailabilityReason(program)
                    ?? 'REGISTRATION_CLOSED',

                    409,
                );
            }

            if (
                program.price === null
                || program.price < 0
            ) {
                throw new ProgramsRepositoryError(
                    'The program price is invalid.',

                    'INVALID_PROGRAM_PRICE',

                    500,
                );
            }

            const free =
                program.price === 0;

            const registrationNumber =
                generateRegistrationNumber();

            const result =
                await transaction.execute(
                    `
                        INSERT INTO program_registrations (
                            registration_number,

                            program_id,

                            customer_id,

                            amount,

                            currency,

                            status,

                            payment_status,

                            registered_at,

                            updated_at
                        )
                        VALUES (
                            ?, ?, ?, ?, ?, ?, ?,
                            UTC_TIMESTAMP(),
                            UTC_TIMESTAMP()
                        )
                    `,

                    [
                        registrationNumber,

                        program.id,

                        ownerId,

                        program.priceDecimal,

                        program.currency,

                        free
                            ? 'confirmed'
                            : 'pending',

                        free
                            ? 'paid'
                            : 'unpaid',
                    ],
                );

            if (result.affectedRows !== 1) {
                throw new ProgramsRepositoryError(
                    'Program registration could not be created.',

                    'PROGRAM_REGISTRATION_FAILED',

                    500,
                );
            }

            const registration =
                await findCustomerRegistration(
                    registrationNumber,

                    ownerId,

                    transaction,
                );

            if (!registration) {
                throw new ProgramsRepositoryError(
                    'The created registration could not be retrieved.',

                    'REGISTRATION_RETRIEVAL_FAILED',

                    500,
                );
            }

            return registration;
        },

        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}

/* =========================================================
   COUNT OCCUPIED PROGRAM SLOTS
========================================================= */

export async function countOccupiedProgramSlots(
    programId,
    executor = database,
) {
    const id = requireId(
        programId,
        'program ID',
    );

    const row = await executor.queryOne(
        `
            SELECT COUNT(*) AS total
            FROM program_registrations
            WHERE program_id = ?
              AND status IN (
                  'pending',
                  'confirmed',
                  'completed'
              )
        `,

        [id],
    );

    return normalizeInteger(
        row?.total,
        0,
    );
}

/* =========================================================
   REGISTRATION EXISTENCE
========================================================= */

export async function registrationExists(
    programId,
    customerId,
) {
    const registration =
        await findRegistrationByProgramAndCustomer(
            programId,

            customerId,
        );

    return registration !== null;
}

/* =========================================================
   CANCEL PROGRAM REGISTRATION

   Cancellation is limited to:
   - Pending or confirmed registrations
   - Before the program starts
   - Unpaid or failed payment status

   Free registrations may also be cancelled.

   Paid registrations requiring refunds must
   use a future refund workflow.
========================================================= */

export async function cancelProgramRegistration(
    identifier,
    customerId,
) {
    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    const existing =
        await findCustomerRegistration(
            identifier,

            ownerId,
        );

    if (!existing) {
        throw new ProgramsRepositoryError(
            'Program registration not found.',

            'PROGRAM_REGISTRATION_NOT_FOUND',

            404,
        );
    }

    return withTransaction(
        async (transaction) => {
            const programLock =
                await lockProgramById(
                    transaction,

                    existing.programId,
                );

            if (!programLock) {
                throw new ProgramsRepositoryError(
                    'Program not found.',

                    'PROGRAM_NOT_FOUND',

                    404,
                );
            }

            const registration =
                await lockRegistration(
                    transaction,

                    existing.id,

                    ownerId,
                );

            if (!registration) {
                throw new ProgramsRepositoryError(
                    'Program registration not found.',

                    'PROGRAM_REGISTRATION_NOT_FOUND',

                    404,
                );
            }

            if (
                registration.status === 'cancelled'
            ) {
                return findCustomerRegistration(
                    existing.id,

                    ownerId,

                    transaction,
                );
            }

            if (
                !['pending', 'confirmed'].includes(
                    registration.status,
                )
            ) {
                throw new ProgramsRepositoryError(
                    'This registration cannot be cancelled.',

                    'REGISTRATION_CANCELLATION_NOT_ALLOWED',

                    409,
                );
            }

            const program =
                await findProgramByIdInternal(
                    existing.programId,

                    transaction,
                );

            if (
                !program
                || program.status === 'completed'
                || (
                    program.startAt
                    && Date.parse(program.startAt)
                    <= Date.now()
                )
                || (
                    program.endAt
                    && Date.parse(program.endAt)
                    <= Date.now()
                )
            ) {
                throw new ProgramsRepositoryError(
                    'The registration cancellation period has ended.',

                    'REGISTRATION_CANCELLATION_CLOSED',

                    409,
                );
            }

            const amount = normalizeNumber(
                registration.amount,
            );

            if (
                registration.payment_status === 'pending'
            ) {
                throw new ProgramsRepositoryError(
                    'A payment is currently pending.',

                    'REGISTRATION_PAYMENT_PENDING',

                    409,
                );
            }

            if (
                amount > 0
                && registration.payment_status === 'paid'
            ) {
                throw new ProgramsRepositoryError(
                    'This registration requires a refund workflow.',

                    'REGISTRATION_REFUND_REQUIRED',

                    409,
                );
            }

            const activePayment =
                await transaction.queryOne(
                    `
                        SELECT
                            CAST(id AS CHAR) AS id
                        FROM payments
                        WHERE program_registration_id = ?
                          AND status IN (
                              'pending',
                              'completed'
                          )
                        LIMIT 1
                        FOR UPDATE
                    `,

                    [registration.id],
                );

            if (activePayment) {
                throw new ProgramsRepositoryError(
                    'An active payment prevents cancellation.',

                    'REGISTRATION_ACTIVE_PAYMENT',

                    409,
                );
            }

            const result =
                await transaction.execute(
                    `
                        UPDATE program_registrations
                        SET
                            status = 'cancelled',

                            updated_at = UTC_TIMESTAMP()
                        WHERE id = ?
                          AND customer_id = ?
                          AND status IN (
                              'pending',
                              'confirmed'
                          )
                    `,

                    [
                        registration.id,

                        ownerId,
                    ],
                );

            if (result.affectedRows !== 1) {
                throw new ProgramsRepositoryError(
                    'Registration cancellation failed.',

                    'REGISTRATION_CANCELLATION_FAILED',

                    409,
                );
            }

            return findCustomerRegistration(
                registration.id,

                ownerId,

                transaction,
            );
        },

        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}

/* =========================================================
   SQL — REGISTRATION PAYMENT SELECT FIELDS

   Existing payments table supports sandbox
   transactions only through CHECK(is_test = TRUE).
========================================================= */

const PAYMENT_SELECT_FIELDS = `
    CAST(pay.id AS CHAR) AS id,

    pay.payment_reference,

    CAST(
        pay.program_registration_id AS CHAR
    ) AS program_registration_id,

    pay.method,

    CAST(pay.amount AS CHAR) AS amount,

    pay.currency,

    pay.status,

    pay.is_test,

    pay.completed_at,

    pay.created_at,

    pay.updated_at
`;

/* =========================================================
   MAP PAYMENT ROW
========================================================= */

export function mapProgramPaymentRow(row) {
    if (!row) {
        return null;
    }

    return {
        id:
            String(row.id),

        reference:
            row.payment_reference,

        paymentReference:
            row.payment_reference,

        registrationId:
            String(
                row.program_registration_id,
            ),

        method:
            row.method,

        amount:
            normalizeNumber(row.amount),

        amountDecimal:
            String(row.amount),

        currency:
            row.currency,

        status:
            row.status,

        isTest:
            normalizeBoolean(
                row.is_test,
            ) === true,

        completedAt:
            normalizeDate(
                row.completed_at,
            ),

        createdAt:
            normalizeDate(
                row.created_at,
            ),

        updatedAt:
            normalizeDate(
                row.updated_at,
            ),
    };
}

/* =========================================================
   LIST CUSTOMER REGISTRATION PAYMENTS
========================================================= */

export async function listRegistrationPayments(
    identifier,
    customerId,
) {
    const registration =
        await findCustomerRegistration(
            identifier,

            customerId,
        );

    if (!registration) {
        return null;
    }

    const rows = await selectRows(
        `
            SELECT
                ${PAYMENT_SELECT_FIELDS}
            FROM payments AS pay
            INNER JOIN program_registrations AS r
                ON r.id = pay.program_registration_id
            WHERE pay.program_registration_id = ?
              AND r.customer_id = ?
            ORDER BY
                pay.created_at DESC,
                pay.id DESC
        `,

        [
            registration.id,

            registration.customerId,
        ],
    );

    return rows.map(
        mapProgramPaymentRow,
    );
}

/* =========================================================
   FIND LATEST REGISTRATION PAYMENT
========================================================= */

export async function findLatestRegistrationPayment(
    identifier,
    customerId,
    executor = database,
) {
    const registration =
        await findCustomerRegistration(
            identifier,

            customerId,

            executor,
        );

    if (!registration) {
        return null;
    }

    const row = await executor.queryOne(
        `
            SELECT
                ${PAYMENT_SELECT_FIELDS}
            FROM payments AS pay
            INNER JOIN program_registrations AS r
                ON r.id = pay.program_registration_id
            WHERE pay.program_registration_id = ?
              AND r.customer_id = ?
            ORDER BY
                pay.created_at DESC,
                pay.id DESC
            LIMIT 1
        `,

        [
            registration.id,

            registration.customerId,
        ],
    );

    return mapProgramPaymentRow(row);
}

/* =========================================================
   FIND REGISTRATION PAYMENT BY REFERENCE
========================================================= */

export async function findRegistrationPaymentByReference(
    reference,
    customerId,
    executor = database,
) {
    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    const paymentReference =
        normalizeText(reference);

    if (!paymentReference) {
        return null;
    }

    const row = await executor.queryOne(
        `
            SELECT
                ${PAYMENT_SELECT_FIELDS}
            FROM payments AS pay
            INNER JOIN program_registrations AS r
                ON r.id = pay.program_registration_id
            WHERE pay.payment_reference = ?
              AND r.customer_id = ?
            LIMIT 1
        `,

        [
            paymentReference,

            ownerId,
        ],
    );

    return mapProgramPaymentRow(row);
}

/* =========================================================
   PAYMENT REFERENCE GENERATOR
========================================================= */

export function generateProgramPaymentReference() {
    const unique = randomUUID()
        .replace(/-/g, '')
        .toUpperCase();

    return `SUEPP-${unique}`;
}

/* =========================================================
   CREATE SANDBOX REGISTRATION PAYMENT

   IMPORTANT:
   - No real funds are collected.
   - Amount and currency come from the registration.
   - Payment is created with pending status.
   - is_test must remain TRUE.
   - Payment completion belongs to the trusted
     Payments module.
   - Never accept a client-supplied payment result.
========================================================= */

export async function createRegistrationPayment({
    registrationId,

    customerId,

    method = 'sandbox',
} = {}) {
    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    if (method !== 'sandbox') {
        throw new ProgramsRepositoryError(
            'Only sandbox program payments are supported.',

            'UNSUPPORTED_PROGRAM_PAYMENT_METHOD',

            400,
        );
    }

    const existing =
        await findCustomerRegistration(
            registrationId,

            ownerId,
        );

    if (!existing) {
        throw new ProgramsRepositoryError(
            'Program registration not found.',

            'PROGRAM_REGISTRATION_NOT_FOUND',

            404,
        );
    }

    return withTransaction(
        async (transaction) => {
            const programLock =
                await lockProgramById(
                    transaction,

                    existing.programId,
                );

            if (!programLock) {
                throw new ProgramsRepositoryError(
                    'Program not found.',

                    'PROGRAM_NOT_FOUND',

                    404,
                );
            }

            const registration =
                await lockRegistration(
                    transaction,

                    existing.id,

                    ownerId,
                );

            if (!registration) {
                throw new ProgramsRepositoryError(
                    'Program registration not found.',

                    'PROGRAM_REGISTRATION_NOT_FOUND',

                    404,
                );
            }

            if (registration.status !== 'pending') {
                throw new ProgramsRepositoryError(
                    'This registration cannot receive payments.',

                    'REGISTRATION_PAYMENT_NOT_ALLOWED',

                    409,
                );
            }

            const program =
                await findProgramByIdInternal(
                    existing.programId,

                    transaction,
                );

            if (
                !program
                || program.status !== 'published'
                || (
                    program.startAt
                    && Date.parse(program.startAt)
                    <= Date.now()
                )
                || (
                    program.endAt
                    && Date.parse(program.endAt)
                    <= Date.now()
                )
            ) {
                throw new ProgramsRepositoryError(
                    'Payment for this program is unavailable.',

                    'PROGRAM_PAYMENT_CLOSED',

                    409,
                );
            }

            const amount = normalizeNumber(
                registration.amount,
            );

            if (
                amount === null
                || amount <= 0
            ) {
                throw new ProgramsRepositoryError(
                    'This registration does not require payment.',

                    'REGISTRATION_PAYMENT_NOT_REQUIRED',

                    409,
                );
            }

            if (
                ['paid', 'refunded'].includes(
                    registration.payment_status,
                )
            ) {
                throw new ProgramsRepositoryError(
                    'This registration is not payable.',

                    'REGISTRATION_ALREADY_SETTLED',

                    409,
                );
            }

            const activePayment =
                await transaction.queryOne(
                    `
                        SELECT
                            ${PAYMENT_SELECT_FIELDS}
                        FROM payments AS pay
                        WHERE pay.program_registration_id = ?
                          AND pay.status IN (
                              'pending',
                              'completed'
                          )
                        ORDER BY pay.id DESC
                        LIMIT 1
                        FOR UPDATE
                    `,

                    [registration.id],
                );

            if (activePayment) {
                if (
                    activePayment.status === 'completed'
                ) {
                    throw new ProgramsRepositoryError(
                        'A completed payment already exists.',

                        'REGISTRATION_ALREADY_PAID',

                        409,
                    );
                }

                return {
                    payment:
                        mapProgramPaymentRow(
                            activePayment,
                        ),

                    registration:
                        await findCustomerRegistration(
                            registration.id,

                            ownerId,

                            transaction,
                        ),

                    reused: true,
                };
            }

            const reference =
                generateProgramPaymentReference();

            const result =
                await transaction.execute(
                    `
                        INSERT INTO payments (
                            payment_reference,

                            order_id,

                            program_registration_id,

                            method,

                            amount,

                            currency,

                            status,

                            is_test,

                            created_at,

                            updated_at
                        )
                        VALUES (
                            ?,
                            NULL,
                            ?,
                            ?,
                            ?,
                            ?,
                            'pending',
                            TRUE,
                            UTC_TIMESTAMP(),
                            UTC_TIMESTAMP()
                        )
                    `,

                    [
                        reference,

                        registration.id,

                        method,

                        registration.amount,

                        registration.currency,
                    ],
                );

            if (result.affectedRows !== 1) {
                throw new ProgramsRepositoryError(
                    'Registration payment could not be created.',

                    'PROGRAM_PAYMENT_CREATION_FAILED',

                    500,
                );
            }

            const updated =
                await transaction.execute(
                    `
                        UPDATE program_registrations
                        SET
                            payment_status = 'pending',

                            updated_at = UTC_TIMESTAMP()
                        WHERE id = ?
                          AND customer_id = ?
                          AND status = 'pending'
                    `,

                    [
                        registration.id,

                        ownerId,
                    ],
                );

            if (updated.affectedRows !== 1) {
                throw new ProgramsRepositoryError(
                    'Registration payment status could not be updated.',

                    'PROGRAM_PAYMENT_STATUS_UPDATE_FAILED',

                    500,
                );
            }

            const payment =
                await findRegistrationPaymentByReference(
                    reference,

                    ownerId,

                    transaction,
                );

            const updatedRegistration =
                await findCustomerRegistration(
                    registration.id,

                    ownerId,

                    transaction,
                );

            if (
                !payment
                || !updatedRegistration
            ) {
                throw new ProgramsRepositoryError(
                    'The created payment could not be retrieved.',

                    'PROGRAM_PAYMENT_RETRIEVAL_FAILED',

                    500,
                );
            }

            return {
                payment,

                registration:
                    updatedRegistration,

                reused: false,
            };
        },

        {
            isolationLevel: 'READ COMMITTED',
        },
    );
}

/* =========================================================
   GET REGISTRATION PAYMENT STATUS
========================================================= */

export async function getRegistrationPaymentStatus(
    identifier,
    customerId,
) {
    return withTransaction(
        async (transaction) => {
            const registration =
                await findCustomerRegistration(
                    identifier,

                    customerId,

                    transaction,
                );

            if (!registration) {
                return null;
            }

            const payment =
                await findLatestRegistrationPayment(
                    registration.id,

                    registration.customerId,

                    transaction,
                );

            return {
                registrationId:
                    registration.id,

                registrationReference:
                    registration.reference,

                registrationStatus:
                    registration.status,

                paymentStatus:
                    registration.paymentStatus,

                paymentRequired:
                    registration.paymentRequired,

                amount:
                    registration.amount,

                currency:
                    registration.currency,

                payment,

                registration,
            };
        },

        {
            isolationLevel: 'REPEATABLE READ',
        },
    );
}

/* =========================================================
   PROGRAM STATISTICS
========================================================= */

export async function getProgramStatistics() {
    const row = await queryOne(
        `
            SELECT
                COUNT(*) AS total_programs,

                COALESCE(
                    SUM(p.is_featured = TRUE),
                    0
                ) AS featured_programs,

                COALESCE(
                    SUM(p.price = 0),
                    0
                ) AS free_programs,

                COALESCE(
                    SUM(
                        p.start_at > UTC_TIMESTAMP()
                        AND p.status IN (
                            'published',
                            'coming_soon'
                        )
                    ),
                    0
                ) AS upcoming_programs,

                COALESCE(
                    SUM(
                        ${REGISTRATION_OPEN_SQL}
                    ),
                    0
                ) AS open_programs,

                COUNT(
                    DISTINCT NULLIF(
                        TRIM(p.category),
                        ''
                    )
                ) AS total_categories
            FROM programs AS p
            WHERE ${PUBLIC_PROGRAM_CONDITION}
        `,
    );

    return {
        totalPrograms:
            normalizeInteger(
                row?.total_programs,
                0,
            ),

        featuredPrograms:
            normalizeInteger(
                row?.featured_programs,
                0,
            ),

        freePrograms:
            normalizeInteger(
                row?.free_programs,
                0,
            ),

        upcomingPrograms:
            normalizeInteger(
                row?.upcoming_programs,
                0,
            ),

        openPrograms:
            normalizeInteger(
                row?.open_programs,
                0,
            ),

        totalCategories:
            normalizeInteger(
                row?.total_categories,
                0,
            ),
    };
}

/* =========================================================
   CUSTOMER PROGRAM STATISTICS
========================================================= */

export async function getCustomerProgramStatistics(
    customerId,
) {
    const ownerId = requireId(
        customerId,
        'customer ID',
    );

    const row = await queryOne(
        `
            SELECT
                COUNT(*) AS total_registrations,

                COALESCE(
                    SUM(status = 'pending'),
                    0
                ) AS pending_registrations,

                COALESCE(
                    SUM(status = 'confirmed'),
                    0
                ) AS confirmed_registrations,

                COALESCE(
                    SUM(status = 'completed'),
                    0
                ) AS completed_registrations,

                COALESCE(
                    SUM(status = 'cancelled'),
                    0
                ) AS cancelled_registrations,

                COALESCE(
                    SUM(
                        status = 'pending'
                        AND amount > 0
                        AND payment_status IN (
                            'unpaid',
                            'failed'
                        )
                    ),
                    0
                ) AS awaiting_payment
            FROM program_registrations
            WHERE customer_id = ?
        `,

        [ownerId],
    );

    return {
        totalRegistrations:
            normalizeInteger(
                row?.total_registrations,
                0,
            ),

        pendingRegistrations:
            normalizeInteger(
                row?.pending_registrations,
                0,
            ),

        confirmedRegistrations:
            normalizeInteger(
                row?.confirmed_registrations,
                0,
            ),

        completedRegistrations:
            normalizeInteger(
                row?.completed_registrations,
                0,
            ),

        cancelledRegistrations:
            normalizeInteger(
                row?.cancelled_registrations,
                0,
            ),

        awaitingPayment:
            normalizeInteger(
                row?.awaiting_payment,
                0,
            ),
    };
}

/* =========================================================
   PROGRAM EXISTENCE
========================================================= */

export async function programExists(id) {
    const program =
        await findProgramById(id);

    return program !== null;
}

/* =========================================================
   COMPATIBILITY EXPORTS
========================================================= */

export {
    listPrograms
    as listPublicPrograms,

    countPrograms
    as countPublicPrograms,

    findProgramBySlug
    as findPublicProgramBySlug,

    findProgramById
    as findPublicProgramById,

    findCustomerRegistration
    as findProgramRegistration,

    listCustomerRegistrations
    as listCustomerPrograms,

    createProgramRegistration
    as createRegistration,

    cancelProgramRegistration
    as cancelRegistration,

    createRegistrationPayment
    as createProgramRegistrationPayment,
};

/* =========================================================
   DEFAULT REPOSITORY EXPORT
========================================================= */

const programsRepository = Object.freeze({
    /* -------------------------------------------------
       PROGRAM CATALOGUE
    ------------------------------------------------- */

    listPrograms,

    countPrograms,

    listProgramsWithPagination,

    findProgramBySlug,

    findProgramById,

    programExists,

    /* -------------------------------------------------
       PROGRAM DISCOVERY
    ------------------------------------------------- */

    listFeaturedPrograms,

    listUpcomingPrograms,

    searchPrograms,

    listProgramsByCategory,

    listProgramsByDeliveryFormat,

    findRelatedPrograms,

    /* -------------------------------------------------
       LOOKUPS
    ------------------------------------------------- */

    listProgramCategories,

    listProgramDeliveryFormats,

    /* -------------------------------------------------
       AVAILABILITY
    ------------------------------------------------- */

    getProgramAvailability,

    getProgramAvailabilityById,

    countOccupiedProgramSlots,

    /* -------------------------------------------------
       CUSTOMER REGISTRATIONS
    ------------------------------------------------- */

    findCustomerRegistration,

    findRegistrationByProgramAndCustomer,

    listCustomerRegistrations,

    countCustomerRegistrations,

    listCustomerRegistrationsWithPagination,

    createProgramRegistration,

    cancelProgramRegistration,

    registrationExists,

    generateRegistrationNumber,

    /* -------------------------------------------------
       REGISTRATION PAYMENTS
    ------------------------------------------------- */

    listRegistrationPayments,

    findLatestRegistrationPayment,

    findRegistrationPaymentByReference,

    createRegistrationPayment,

    getRegistrationPaymentStatus,

    generateProgramPaymentReference,

    /* -------------------------------------------------
       STATISTICS
    ------------------------------------------------- */

    getProgramStatistics,

    getCustomerProgramStatistics,

    /* -------------------------------------------------
       NORMALIZATION
    ------------------------------------------------- */

    mapProgramRow,

    mapRegistrationRow,

    mapProgramPaymentRow,

    buildProgramFilters,

    /* -------------------------------------------------
       COMPATIBILITY
    ------------------------------------------------- */

    listPublicPrograms:
        listPrograms,

    countPublicPrograms:
        countPrograms,

    findPublicProgramBySlug:
        findProgramBySlug,

    findPublicProgramById:
        findProgramById,

    findProgramRegistration:
        findCustomerRegistration,

    listCustomerPrograms:
        listCustomerRegistrations,

    createRegistration:
        createProgramRegistration,

    cancelRegistration:
        cancelProgramRegistration,

    createProgramRegistrationPayment:
        createRegistrationPayment,
});

export default programsRepository;
