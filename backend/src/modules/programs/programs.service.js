import * as repository from './programs.repository.js';

import {
    PROGRAMS_VALIDATION_LIMITS,
    PROGRAM_SORT_OPTIONS,
    PROGRAM_DELIVERY_FORMATS,

    validateListProgramsQuery,
    validateListCustomerRegistrationsQuery,
    validateProgramId,
    validateProgramSlug,
    validateProgramCustomerId,
    validateProgramRegistrationId,
    validateProgramSearch,
    validateRelatedProgramsLimit,
    validateRegisterProgramBody,
    validateCancelProgramRegistrationBody,
    validateCreateRegistrationPaymentBody,
    formatProgramsValidationErrors,
} from './programs.validation.js';

/* =========================================================
   SUE — PROGRAMS SERVICE

   File:
   src/modules/programs/programs.service.js

   Responsibilities:
   - Public program discovery
   - Program availability
   - Related programs
   - Customer registration
   - Registration eligibility
   - Registration ownership
   - Registration cancellation
   - Sandbox payment management
   - Response normalization
   - Business rule enforcement
========================================================= */

/* =========================================================
   SERVICE CONFIGURATION
========================================================= */

export const PROGRAMS_SERVICE_LIMITS = Object.freeze({
    DEFAULT_PAGE:
        PROGRAMS_VALIDATION_LIMITS.DEFAULT_PAGE,

    DEFAULT_LIMIT:
        PROGRAMS_VALIDATION_LIMITS.DEFAULT_LIMIT,

    MAX_LIMIT:
        PROGRAMS_VALIDATION_LIMITS.MAX_LIMIT,

    DEFAULT_RELATED_LIMIT:
        PROGRAMS_VALIDATION_LIMITS.DEFAULT_RELATED_LIMIT,

    MAX_RELATED_LIMIT:
        PROGRAMS_VALIDATION_LIMITS.MAX_RELATED_LIMIT,

    DEFAULT_FEATURED_LIMIT: 4,

    DEFAULT_UPCOMING_LIMIT: 6,

    DEFAULT_CURRENCY: 'KES',
});

export const PROGRAMS_SERVICE_CAPABILITIES =
    Object.freeze({
        catalogue: true,

        registration: true,

        cancellation: true,

        sandboxPayments: true,

        livePayments: false,

        registrationSearch: false,

        registrationOldestFirst: false,

        awaitingPaymentFilter: false,

        persistentConsent: false,

        persistentCancellationReason: false,

        persistentIdempotency: false,
    });

const HIDDEN_PROGRAM_STATUSES = new Set([
    'draft',
    'archived',
    'inactive',
    'deleted',
    'cancelled',
]);

const CLOSED_REGISTRATION_STATUSES = new Set([
    ...HIDDEN_PROGRAM_STATUSES,

    'completed',
    'closed',
    'sold_out',
    'coming_soon',
]);

const CANCELLABLE_REGISTRATION_STATUSES =
    new Set([
        'pending',
        'confirmed',
    ]);

const PAYMENT_BLOCKING_STATUSES = new Set([
    'paid',
    'pending',
    'refunded',
]);

/* =========================================================
   SERVICE ERROR
========================================================= */

export class ProgramsServiceError extends Error {
    constructor(
        message,
        statusCode = 500,
        code = 'PROGRAMS_SERVICE_ERROR',
        details = undefined,
    ) {
        super(message);

        this.name = 'ProgramsServiceError';

        this.status = statusCode;

        this.statusCode = statusCode;

        this.code = code;

        this.details = details;

        this.isOperational =
            statusCode < 500;

        Error.captureStackTrace?.(
            this,
            ProgramsServiceError,
        );
    }
}

/* =========================================================
   ERROR NORMALIZATION
========================================================= */

function normalizeServiceError(error) {
    if (
        error instanceof ProgramsServiceError
    ) {
        return error;
    }

    if (
        error?.name === 'ZodError'
        || Array.isArray(error?.issues)
    ) {
        return new ProgramsServiceError(
            'Please review the supplied information.',

            422,

            'VALIDATION_ERROR',

            formatProgramsValidationErrors(
                error,
            ),
        );
    }

    const statusCode = Number(
        error?.statusCode
        ?? error?.status
        ?? 500,
    );

    if (
        Number.isInteger(statusCode)
        && statusCode >= 400
        && statusCode < 500
    ) {
        return new ProgramsServiceError(
            error.message
            || 'The request could not be completed.',

            statusCode,

            error.code
            || 'PROGRAM_REQUEST_ERROR',
        );
    }

    const serviceError =
        new ProgramsServiceError(
            'The program operation could not be completed.',

            500,

            'PROGRAMS_SERVICE_ERROR',
        );

    serviceError.cause = error;

    return serviceError;
}

async function executeServiceOperation(
    operation,
) {
    try {
        return await operation();
    } catch (error) {
        throw normalizeServiceError(error);
    }
}

/* =========================================================
   REPOSITORY METHOD RESOLUTION

   Supports the primary repository exports
   and established compatibility aliases.

   Missing operations fail explicitly.
========================================================= */

function resolveRepositoryMethod(
    ...names
) {
    for (const name of names) {
        const method =
            repository[name]
            ?? repository.default?.[name];

        if (typeof method === 'function') {
            return method;
        }
    }

    throw new ProgramsServiceError(
        'The requested program operation is not configured.',

        503,

        'PROGRAM_REPOSITORY_OPERATION_UNAVAILABLE',
    );
}

/* =========================================================
   GENERAL NORMALIZATION HELPERS
========================================================= */

function normalizeText(value) {
    return value === undefined
        || value === null
        ? ''
        : String(value).trim();
}

function normalizeIdentifier(value) {
    if (
        value === undefined
        || value === null
    ) {
        return null;
    }

    if (
        typeof value === 'number'
        && !Number.isSafeInteger(value)
    ) {
        return null;
    }

    const identifier =
        normalizeText(value);

    return identifier || null;
}

function normalizeSlug(value) {
    return normalizeText(value)
        .normalize('NFKD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '');
}

function normalizeBoolean(
    value,
    fallback = false,
) {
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

    return fallback;
}

function normalizeNumber(
    value,
    fallback = null,
) {
    if (
        value === undefined
        || value === null
        || value === ''
        || typeof value === 'boolean'
        || ![
            'number',
            'string',
        ].includes(typeof value)
    ) {
        return fallback;
    }

    const number = Number(value);

    return (
        Number.isFinite(number)
        && number >= 0
    )
        ? number
        : fallback;
}

function normalizeInteger(
    value,
    fallback = null,
) {
    const number =
        normalizeNumber(value);

    return Number.isSafeInteger(number)
        ? number
        : fallback;
}

function normalizeCurrency(value) {
    const currency =
        normalizeText(value)
            .toUpperCase();

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : PROGRAMS_SERVICE_LIMITS.DEFAULT_CURRENCY;
}

function normalizeDate(value) {
    if (!value) {
        return null;
    }

    let input = value;

    if (typeof value === 'string') {
        input = value.trim();

        if (
            /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/
                .test(input)
        ) {
            input =
                input.replace(' ', 'T')
                + 'Z';
        }
    }

    const date =
        input instanceof Date
            ? input
            : new Date(input);

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString();
}

function getDateTimestamp(value) {
    const date =
        normalizeDate(value);

    return date
        ? Date.parse(date)
        : null;
}

function parseJson(
    value,
    fallback = null,
) {
    if (
        value === undefined
        || value === null
    ) {
        return fallback;
    }

    if (Buffer.isBuffer(value)) {
        return parseJson(
            value.toString('utf8'),
            fallback,
        );
    }

    if (typeof value === 'object') {
        return value;
    }

    if (typeof value !== 'string') {
        return fallback;
    }

    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
}

function normalizeStringCollection(value) {
    const parsed =
        parseJson(value, value);

    const items =
        Array.isArray(parsed)
            ? parsed
            : typeof parsed === 'string'
                ? [parsed]
                : [];

    return [
        ...new Set(
            items
                .map((item) => {
                    if (
                        typeof item === 'string'
                    ) {
                        return item.trim();
                    }

                    return normalizeText(
                        item?.name
                        ?? item?.title
                        ?? item?.label,
                    );
                })
                .filter(Boolean),
        ),
    ];
}

function normalizeImageUrl(value) {
    const url = normalizeText(
        typeof value === 'object'
            ? value?.url
            : value,
    );

    if (
        !url
        || /[\u0000-\u001F\u007F]/u.test(url)
    ) {
        return '';
    }

    if (
        url.startsWith('/')
        && !url.startsWith('//')
        && !url.includes('\\')
    ) {
        return url;
    }

    try {
        const parsed = new URL(url);

        return [
            'https:',
            'http:',
        ].includes(parsed.protocol)
            ? parsed.href
            : '';
    } catch {
        return '';
    }
}

function normalizeDeliveryFormat(value) {
    return normalizeText(value)
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
}

function createLabel(value) {
    return normalizeText(value)
        .replace(/[_-]+/g, ' ')
        .replace(
            /\b\p{L}/gu,
            (character) =>
                character.toUpperCase(),
        );
}

/* =========================================================
   REPOSITORY RESPONSE HELPERS
========================================================= */

function extractEntity(
    payload,
    key,
) {
    if (!payload) {
        return null;
    }

    if (
        typeof payload !== 'object'
        || Array.isArray(payload)
    ) {
        throw new ProgramsServiceError(
            'An invalid repository response was received.',

            500,

            'INVALID_PROGRAM_REPOSITORY_RESPONSE',
        );
    }

    if (
        key
        && Object.hasOwn(payload, key)
    ) {
        return payload[key];
    }

    return payload;
}

function extractCollection(
    payload,
    keys = [],
) {
    if (Array.isArray(payload)) {
        return payload;
    }

    if (
        payload
        && typeof payload === 'object'
    ) {
        for (
            const key of [
                'items',
                ...keys,
            ]
        ) {
            if (
                Array.isArray(payload[key])
            ) {
                return payload[key];
            }
        }
    }

    throw new ProgramsServiceError(
        'An invalid program collection was received.',

        500,

        'INVALID_PROGRAM_COLLECTION',
    );
}

/* =========================================================
   AUTHENTICATED CUSTOMER CONTEXT

   This argument must originate from trusted
   authentication middleware, never req.body.
========================================================= */

function requireCustomerContext(customer) {
    const rawId =
        typeof customer === 'object'
            ? customer?.id
            ?? customer?.customerId
            ?? customer?.customer_id
            : customer;

    if (
        rawId === undefined
        || rawId === null
        || rawId === ''
    ) {
        throw new ProgramsServiceError(
            'Please sign in to continue.',

            401,

            'CUSTOMER_AUTHENTICATION_REQUIRED',
        );
    }

    const customerId =
        validateProgramCustomerId(rawId);

    if (
        customer
        && typeof customer === 'object'
    ) {
        const status =
            normalizeText(customer.status)
                .toLowerCase();

        if (
            [
                'suspended',
                'disabled',
                'deactivated',
                'deleted',
                'locked',
            ].includes(status)
        ) {
            throw new ProgramsServiceError(
                'This customer account cannot perform this operation.',

                403,

                'CUSTOMER_ACCOUNT_UNAVAILABLE',
            );
        }

        return {
            ...customer,

            id: customerId,
        };
    }

    return {
        id: customerId,
    };
}

/* =========================================================
   PROGRAM CATEGORY NORMALIZATION
========================================================= */

export function normalizeProgramCategory(
    value,
) {
    if (!value) {
        return null;
    }

    const raw =
        typeof value === 'string'
            ? {
                name: value,
            }
            : value;

    const name = normalizeText(
        raw.name
        ?? raw.label
        ?? raw.title,
    );

    const slug = normalizeSlug(
        raw.slug
        ?? raw.value
        ?? name,
    );

    if (!name || !slug) {
        return null;
    }

    const articleCount =
        normalizeInteger(
            raw.programCount
            ?? raw.program_count
            ?? raw.count,
        );

    return {
        id:
            normalizeIdentifier(raw.id)
            ?? slug,

        name,

        label: name,

        slug,

        value: slug,

        description:
            normalizeText(
                raw.description,
            ),

        image:
            normalizeImageUrl(
                raw.image
                ?? raw.imageUrl
                ?? raw.image_url,
            ),

        count: articleCount,

        programCount: articleCount,
    };
}

/* =========================================================
   DELIVERY FORMAT NORMALIZATION
========================================================= */

export function normalizeProgramDeliveryFormat(
    value,
) {
    const raw =
        typeof value === 'string'
            ? {
                value,
            }
            : value;

    const format =
        normalizeDeliveryFormat(
            raw?.value
            ?? raw?.slug
            ?? raw?.name
            ?? raw?.id,
        );

    if (
        !PROGRAM_DELIVERY_FORMATS
            .includes(format)
    ) {
        return null;
    }

    const label =
        normalizeText(raw?.label)
        || createLabel(format);

    return {
        id: format,

        value: format,

        slug: format,

        name: label,

        label,

        description:
            normalizeText(
                raw?.description,
            ),

        count:
            normalizeInteger(
                raw?.count
                ?? raw?.programCount,
            ),
    };
}

/* =========================================================
   PUBLIC PROGRAM VISIBILITY
========================================================= */

export function isPublicProgram(program) {
    if (
        !program
        || typeof program !== 'object'
    ) {
        return false;
    }

    const status =
        normalizeText(program.status)
            .toLowerCase();

    if (
        !status
        || HIDDEN_PROGRAM_STATUSES
            .has(status)
    ) {
        return false;
    }

    if (
        program.isPublished === false
        || program.isVisible === false
        || program.is_published === false
        || program.is_visible === false
    ) {
        return false;
    }

    return true;
}

/* =========================================================
   PROGRAM AVAILABILITY NORMALIZATION
========================================================= */

export function normalizeProgramAvailability(
    payload,
) {
    const raw =
        extractEntity(
            payload,
            'availability',
        );

    if (!raw) {
        throw new ProgramsServiceError(
            'Program availability could not be verified.',

            500,

            'INVALID_PROGRAM_AVAILABILITY',
        );
    }

    const status =
        normalizeText(raw.status)
            .toLowerCase();

    const price =
        normalizeNumber(
            raw.price
            ?? raw.registrationFee
            ?? raw.registration_fee,
        );

    const capacity =
        normalizeInteger(raw.capacity);

    const occupiedSlots =
        normalizeInteger(
            raw.occupiedSlots
            ?? raw.occupied_slots,
        );

    let remainingSlots =
        normalizeInteger(
            raw.remainingSlots
            ?? raw.remaining_slots
            ?? raw.availableSlots,
        );

    if (
        remainingSlots === null
        && capacity !== null
        && occupiedSlots !== null
    ) {
        remainingSlots = Math.max(
            0,

            capacity - occupiedSlots,
        );
    }

    const registrationDeadline =
        normalizeDate(
            raw.registrationDeadline
            ?? raw.registration_deadline,
        );

    const deadlineTimestamp =
        getDateTimestamp(
            registrationDeadline,
        );

    const endTimestamp =
        getDateTimestamp(
            raw.endDate
            ?? raw.end_date,
        );

    const deadlinePassed =
        deadlineTimestamp !== null
        && deadlineTimestamp <= Date.now();

    const programEnded =
        endTimestamp !== null
        && endTimestamp <= Date.now();

    const explicitlyOpen =
        normalizeBoolean(
            raw.canRegister
            ?? raw.registrationOpen
            ?? raw.registration_open
            ?? raw.isOpen,
        );

    let reason =
        normalizeText(raw.reason)
        || null;

    if (
        !status
        || CLOSED_REGISTRATION_STATUSES
            .has(status)
    ) {
        reason = 'PROGRAM_UNAVAILABLE';
    } else if (deadlinePassed) {
        reason = 'REGISTRATION_DEADLINE_PASSED';
    } else if (programEnded) {
        reason = 'PROGRAM_ENDED';
    } else if (
        remainingSlots !== null
        && remainingSlots <= 0
    ) {
        reason = 'PROGRAM_FULL';
    } else if (price === null) {
        reason = 'PROGRAM_PRICE_UNAVAILABLE';
    } else if (!explicitlyOpen) {
        reason =
            reason
            || 'REGISTRATION_CLOSED';
    }

    const canRegister =
        explicitlyOpen
        && Boolean(status)
        && !CLOSED_REGISTRATION_STATUSES
            .has(status)
        && !deadlinePassed
        && !programEnded
        && price !== null
        && (
            remainingSlots === null
            || remainingSlots > 0
        );

    const minimumAge =
        normalizeInteger(
            raw.minimumAge
            ?? raw.minimum_age,
        );

    const guardianConsentRequired =
        normalizeBoolean(
            raw.guardianConsentRequired
            ?? raw.guardian_consent_required,
        );

    return {
        programId:
            normalizeIdentifier(
                raw.programId
                ?? raw.program_id
                ?? raw.id,
            ),

        slug:
            normalizeText(raw.slug),

        status,

        canRegister,

        registrationOpen:
            canRegister,

        isOpen:
            canRegister,

        capacity,

        occupiedSlots,

        remainingSlots,

        registrationDeadline,

        price,

        registrationFee: price,

        currency:
            normalizeCurrency(
                raw.currency,
            ),

        minimumAge,

        guardianConsentRequired,

        reason:
            canRegister
                ? null
                : reason,

        message:
            canRegister
                ? 'Registration is open.'
                : 'Registration is currently unavailable.',

        isMock: false,
    };
}

/* =========================================================
   PROGRAM RESPONSE NORMALIZATION
========================================================= */

export function normalizeProgram(payload) {
    const raw =
        extractEntity(
            payload,
            'program',
        );

    if (!raw) {
        return null;
    }

    const id =
        normalizeIdentifier(raw.id);

    const title =
        normalizeText(
            raw.title
            ?? raw.name,
        );

    const slug =
        normalizeText(raw.slug);

    if (!id || !title || !slug) {
        throw new ProgramsServiceError(
            'An invalid program record was received.',

            500,

            'INVALID_PROGRAM_RECORD',
        );
    }

    const category =
        normalizeProgramCategory(
            raw.category
            ?? {
                id:
                    raw.categoryId
                    ?? raw.category_id,

                name:
                    raw.categoryName
                    ?? raw.category_name,

                slug:
                    raw.categorySlug
                    ?? raw.category_slug,
            },
        );

    const deliveryFormat =
        normalizeDeliveryFormat(
            raw.deliveryFormat
            ?? raw.delivery_format
            ?? raw.format,
        );

    const imageUrl =
        normalizeImageUrl(
            raw.imageUrl
            ?? raw.image_url
            ?? raw.image
            ?? raw.coverImage,
        );

    const imageAlt =
        normalizeText(
            raw.imageAlt
            ?? raw.image_alt
            ?? raw.image?.alt,
        )
        || title;

    const durationMinutes =
        normalizeInteger(
            raw.durationMinutes
            ?? raw.duration_minutes,
        );

    const duration =
        normalizeText(raw.duration)
        || (
            durationMinutes !== null
                ? `${durationMinutes} minutes`
                : ''
        );

    const availability =
        normalizeProgramAvailability({
            ...raw,

            programId: id,
        });

    const isFeatured =
        normalizeBoolean(
            raw.isFeatured
            ?? raw.is_featured
            ?? raw.featured,
        );

    const description =
        normalizeText(
            raw.description
            ?? raw.summary,
        );

    const startDate =
        normalizeDate(
            raw.startDate
            ?? raw.start_date,
        );

    const endDate =
        normalizeDate(
            raw.endDate
            ?? raw.end_date,
        );

    return {
        id,

        title,

        name: title,

        slug,

        description,

        shortDescription:
            normalizeText(
                raw.shortDescription
                ?? raw.short_description
                ?? raw.excerpt
                ?? description,
            ),

        category,

        categoryId:
            normalizeIdentifier(
                raw.categoryId
                ?? raw.category_id
                ?? category?.id,
            ),

        categoryName:
            category?.name ?? '',

        categorySlug:
            category?.slug ?? '',

        deliveryFormat,

        format: deliveryFormat,

        deliveryFormatLabel:
            createLabel(deliveryFormat),

        location:
            normalizeText(raw.location),

        venue:
            normalizeText(raw.venue),

        duration,

        durationMinutes,

        image: imageUrl,

        imageUrl,

        imageAlt,

        coverImage: {
            url: imageUrl,

            alt: imageAlt,
        },

        price: availability.price,

        registrationFee:
            availability.price,

        currency:
            availability.currency,

        isFree:
            availability.price === 0,

        startDate,

        endDate,

        registrationDeadline:
            availability.registrationDeadline,

        capacity:
            availability.capacity,

        occupiedSlots:
            availability.occupiedSlots,

        remainingSlots:
            availability.remainingSlots,

        registrationEnabled:
            normalizeBoolean(
                raw.registrationEnabled
                ?? raw.registration_enabled,
            ),

        registrationOpen:
            availability.canRegister,

        canRegister:
            availability.canRegister,

        minimumAge:
            availability.minimumAge,

        guardianConsentRequired:
            availability.guardianConsentRequired,

        status:
            availability.status,

        isFeatured,

        featured: isFeatured,

        isPublished:
            isPublicProgram(raw),

        isVisible:
            isPublicProgram(raw),

        facilitator:
            normalizeText(
                raw.facilitator
                ?? raw.facilitatorName,
            ),

        audience:
            normalizeStringCollection(
                raw.audience
                ?? raw.targetAudience
                ?? raw.target_audience,
            ),

        benefits:
            normalizeStringCollection(
                raw.benefits,
            ),

        requirements:
            normalizeStringCollection(
                raw.requirements,
            ),

        objectives:
            normalizeStringCollection(
                raw.objectives,
            ),

        topics:
            normalizeStringCollection(
                raw.topics,
            ),

        tags:
            normalizeStringCollection(
                raw.tags,
            ),

        content:
            parseJson(
                raw.content,
                raw.content ?? null,
            ),

        schedule:
            parseJson(
                raw.schedule,
                [],
            ),

        createdAt:
            normalizeDate(
                raw.createdAt
                ?? raw.created_at,
            ),

        updatedAt:
            normalizeDate(
                raw.updatedAt
                ?? raw.updated_at,
            ),

        isMock: false,
    };
}

/* =========================================================
   PROGRAM COLLECTION NORMALIZATION
========================================================= */

export function normalizePrograms(payload) {
    const items =
        extractCollection(
            payload,

            [
                'programs',
                'relatedPrograms',
            ],
        );

    const seen = new Set();

    const programs = [];

    for (const item of items) {
        if (!isPublicProgram(item)) {
            continue;
        }

        const program =
            normalizeProgram(item);

        if (
            !program
            || seen.has(program.id)
        ) {
            continue;
        }

        seen.add(program.id);

        programs.push(program);
    }

    return programs;
}

/* =========================================================
   PAGINATION NORMALIZATION
========================================================= */

function normalizePagination(
    pagination,
    query,
    itemCount,
) {
    const raw = pagination ?? {};

    const page =
        normalizeInteger(
            raw.page
            ?? raw.currentPage,

            query.page,
        );

    const limit =
        normalizeInteger(
            raw.limit
            ?? raw.pageSize,

            query.limit,
        );

    const total =
        normalizeInteger(
            raw.total
            ?? raw.totalItems
            ?? raw.totalCount,
        );

    if (
        !page
        || !limit
        || total === null
        || page !== query.page
        || limit !== query.limit
        || itemCount > limit
    ) {
        throw new ProgramsServiceError(
            'Invalid pagination information was received.',

            500,

            'INVALID_PROGRAM_PAGINATION',
        );
    }

    const totalPages =
        Math.ceil(total / limit);

    return {
        page,

        currentPage: page,

        limit,

        pageSize: limit,

        total,

        totalItems: total,

        totalPages,

        itemCount,

        hasNextPage:
            page < totalPages,

        hasPreviousPage:
            page > 1,
    };
}

/* =========================================================
   GET PUBLIC PROGRAMS
========================================================= */

export async function getPrograms(
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const query =
                validateListProgramsQuery(
                    options,
                );

            const listPrograms =
                resolveRepositoryMethod(
                    'listProgramsWithPagination',
                );

            const result =
                await listPrograms(query);

            const items =
                normalizePrograms(result);

            return {
                items,

                pagination:
                    normalizePagination(
                        result.pagination,

                        query,

                        items.length,
                    ),

                isMock: false,
            };
        },
    );
}

/* =========================================================
   REQUIRE PUBLIC PROGRAM
========================================================= */

function requirePublicProgram(payload) {
    const raw =
        extractEntity(
            payload,
            'program',
        );

    if (!isPublicProgram(raw)) {
        throw new ProgramsServiceError(
            'The requested program was not found.',

            404,

            'PROGRAM_NOT_FOUND',
        );
    }

    return normalizeProgram(raw);
}

/* =========================================================
   GET PROGRAM BY SLUG
========================================================= */

export async function getProgramBySlug(
    slug,
) {
    return executeServiceOperation(
        async () => {
            const identifier =
                validateProgramSlug(slug);

            const findProgram =
                resolveRepositoryMethod(
                    'findProgramBySlug',
                    'findPublicProgramBySlug',
                );

            const program =
                await findProgram(identifier);

            return requirePublicProgram(
                program,
            );
        },
    );
}

/* =========================================================
   GET PROGRAM BY ID
========================================================= */

export async function getProgramById(id) {
    return executeServiceOperation(
        async () => {
            const identifier =
                validateProgramId(id);

            const findProgram =
                resolveRepositoryMethod(
                    'findProgramById',
                    'findPublicProgramById',
                );

            const program =
                await findProgram(identifier);

            return requirePublicProgram(
                program,
            );
        },
    );
}

/* =========================================================
   FEATURED PROGRAMS
========================================================= */

export async function getFeaturedPrograms(
    limit =
    PROGRAMS_SERVICE_LIMITS.DEFAULT_FEATURED_LIMIT,

    options = {},
) {
    const result =
        await getPrograms({
            ...options,

            page: 1,

            limit,

            featured: true,

            sort: 'featured',
        });

    return result.items;
}

/* =========================================================
   UPCOMING PROGRAMS
========================================================= */

export async function getUpcomingPrograms(
    limit =
    PROGRAMS_SERVICE_LIMITS.DEFAULT_UPCOMING_LIMIT,

    options = {},
) {
    const result =
        await getPrograms({
            ...options,

            page: 1,

            limit,

            upcoming: true,

            sort: 'upcoming',
        });

    return result.items;
}

/* =========================================================
   FREE PROGRAMS
========================================================= */

export async function getFreePrograms(
    options = {},
) {
    return getPrograms({
        ...options,

        free: true,
    });
}

/* =========================================================
   SEARCH PROGRAMS
========================================================= */

export async function searchPrograms(
    search,
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const term =
                validateProgramSearch(search);

            return getPrograms({
                ...options,

                search: term,
            });
        },
    );
}

/* =========================================================
   PROGRAMS BY CATEGORY
========================================================= */

export async function getProgramsByCategory(
    category,
    options = {},
) {
    return getPrograms({
        ...options,

        category,
    });
}

/* =========================================================
   PROGRAMS BY DELIVERY FORMAT
========================================================= */

export async function getProgramsByDeliveryFormat(
    deliveryFormat,
    options = {},
) {
    return getPrograms({
        ...options,

        deliveryFormat,
    });
}

/* =========================================================
   PROGRAMS BY LOCATION
========================================================= */

export async function getProgramsByLocation(
    location,
    options = {},
) {
    return getPrograms({
        ...options,

        location,
    });
}

/* =========================================================
   PROGRAMS BY PRICE RANGE
========================================================= */

export async function getProgramsByPriceRange(
    minPrice,
    maxPrice,
    options = {},
) {
    return getPrograms({
        ...options,

        minPrice,

        maxPrice,
    });
}

/* =========================================================
   OPEN PROGRAMS
========================================================= */

export async function getOpenPrograms(
    options = {},
) {
    return getPrograms({
        ...options,

        registrationOpen: true,
    });
}

/* =========================================================
   PROGRAM CATEGORIES
========================================================= */

export async function getProgramCategories() {
    return executeServiceOperation(
        async () => {
            const listCategories =
                resolveRepositoryMethod(
                    'listProgramCategories',
                    'getProgramCategories',
                );

            const result =
                await listCategories();

            return extractCollection(
                result,

                ['categories'],
            )
                .map(
                    normalizeProgramCategory,
                )
                .filter(Boolean);
        },
    );
}

/* =========================================================
   PROGRAM DELIVERY FORMATS
========================================================= */

export async function getProgramDeliveryFormats() {
    return executeServiceOperation(
        async () => {
            const listFormats =
                repository.listProgramDeliveryFormats
                ?? repository.default
                    ?.listProgramDeliveryFormats;

            if (
                typeof listFormats !== 'function'
            ) {
                return PROGRAM_DELIVERY_FORMATS
                    .map(
                        normalizeProgramDeliveryFormat,
                    )
                    .filter(Boolean);
            }

            const result =
                await listFormats();

            return extractCollection(
                result,

                ['deliveryFormats', 'formats'],
            )
                .map(
                    normalizeProgramDeliveryFormat,
                )
                .filter(Boolean);
        },
    );
}

/* =========================================================
   PROGRAM LOOKUPS
========================================================= */

export async function getProgramLookups() {
    return executeServiceOperation(
        async () => {
            const [
                categories,

                deliveryFormats,
            ] = await Promise.all([
                getProgramCategories(),

                getProgramDeliveryFormats(),
            ]);

            return {
                categories,

                deliveryFormats,
            };
        },
    );
}

/* =========================================================
   RELATED PROGRAMS
========================================================= */

export async function getRelatedPrograms(
    slug,
    limit =
    PROGRAMS_SERVICE_LIMITS.DEFAULT_RELATED_LIMIT,
) {
    return executeServiceOperation(
        async () => {
            const identifier =
                validateProgramSlug(slug);

            const maximum =
                validateRelatedProgramsLimit(
                    limit,
                );

            const program =
                await getProgramBySlug(
                    identifier,
                );

            const findRelated =
                resolveRepositoryMethod(
                    'findRelatedPrograms',
                    'listRelatedPrograms',
                );

            /*
             * Repository integration assumption:
             * Related programs are retrieved using
             * the source program's database ID.
             */

            const result =
                await findRelated(
                    program.id,

                    maximum,
                );

            return normalizePrograms(result)
                .filter(
                    (item) =>
                        item.id !== program.id
                        && item.slug !== program.slug,
                )
                .slice(0, maximum);
        },
    );
}

/* =========================================================
   PROGRAM AVAILABILITY
========================================================= */

export async function getProgramAvailability(
    slug,
) {
    return executeServiceOperation(
        async () => {
            const identifier =
                validateProgramSlug(slug);

            const program =
                await getProgramBySlug(
                    identifier,
                );

            const getAvailability =
                resolveRepositoryMethod(
                    'getProgramAvailability',
                );

            const result =
                await getAvailability(
                    identifier,
                );

            if (!result) {
                throw new ProgramsServiceError(
                    'Program availability could not be verified.',

                    503,

                    'PROGRAM_AVAILABILITY_UNAVAILABLE',
                );
            }

            const availability =
                extractEntity(
                    result,
                    'availability',
                );

            return normalizeProgramAvailability({
                ...program,

                ...availability,

                programId: program.id,

                slug: program.slug,
            });
        },
    );
}

/* =========================================================
   VERIFIED CUSTOMER AGE

   Only trusted, server-side verification
   information may establish eligibility.
========================================================= */

function calculateAge(dateOfBirth) {
    const date =
        normalizeDate(dateOfBirth);

    if (!date) {
        return null;
    }

    const birth = new Date(date);

    const now = new Date();

    if (birth > now) {
        return null;
    }

    let age =
        now.getUTCFullYear()
        - birth.getUTCFullYear();

    const monthDifference =
        now.getUTCMonth()
        - birth.getUTCMonth();

    if (
        monthDifference < 0
        || (
            monthDifference === 0
            && now.getUTCDate()
            < birth.getUTCDate()
        )
    ) {
        age -= 1;
    }

    return age >= 0 && age <= 130
        ? age
        : null;
}

function getVerifiedCustomerAge(
    customer,
) {
    if (
        customer.ageVerified !== true
    ) {
        return null;
    }

    const dateOfBirth =
        customer.dateOfBirth
        ?? customer.date_of_birth;

    if (!dateOfBirth) {
        return null;
    }

    return calculateAge(dateOfBirth);
}

/* =========================================================
   PROGRAM ELIGIBILITY

   Guardian consent is not inferred from
   acceptance of terms or privacy policies.

   Until a persistent guardian-consent
   workflow exists, required consent
   cannot be considered satisfied.
========================================================= */

function assertProgramEligibility(
    customer,
    availability,
) {
    const minimumAge =
        availability.minimumAge;

    if (
        minimumAge !== null
        && minimumAge > 0
    ) {
        const age =
            getVerifiedCustomerAge(
                customer,
            );

        if (age === null) {
            throw new ProgramsServiceError(
                'Age eligibility must be verified before registration.',

                403,

                'PROGRAM_AGE_VERIFICATION_REQUIRED',
            );
        }

        if (age < minimumAge) {
            throw new ProgramsServiceError(
                'The minimum age requirement for this program has not been met.',

                403,

                'PROGRAM_MINIMUM_AGE_NOT_MET',
            );
        }
    }

    if (
        availability.guardianConsentRequired
    ) {
        throw new ProgramsServiceError(
            'Verified guardian consent is required before registration.',

            403,

            'PROGRAM_GUARDIAN_CONSENT_REQUIRED',
        );
    }
}

/* =========================================================
   REGISTRATION CONTACT VERIFICATION

   Registration contact information must
   correspond to the authenticated account.

   The existing registration table does
   not independently persist all submitted
   contact fields.
========================================================= */

function normalizeComparablePhone(value) {
    return normalizeText(value)
        .replace(/[\s()+-]/g, '');
}

function assertRegistrationContact(
    customer,
    payload,
) {
    const accountEmail =
        normalizeText(customer.email)
            .toLowerCase();

    const accountFirstName =
        normalizeText(
            customer.firstName
            ?? customer.first_name,
        );

    const accountLastName =
        normalizeText(
            customer.lastName
            ?? customer.last_name,
        );

    if (
        !accountEmail
        || !accountFirstName
        || !accountLastName
    ) {
        throw new ProgramsServiceError(
            'Complete your customer profile before registering.',

            409,

            'CUSTOMER_PROFILE_REQUIRED',
        );
    }

    if (
        accountEmail
        !== payload.email.toLowerCase()
    ) {
        throw new ProgramsServiceError(
            'Use the email address associated with your account.',

            422,

            'REGISTRATION_EMAIL_MISMATCH',
        );
    }

    if (
        accountFirstName.toLowerCase()
        !== payload.firstName.toLowerCase()

        || accountLastName.toLowerCase()
        !== payload.lastName.toLowerCase()
    ) {
        throw new ProgramsServiceError(
            'Registration names must match your customer profile.',

            422,

            'REGISTRATION_NAME_MISMATCH',
        );
    }

    if (payload.phone) {
        const accountPhone =
            normalizeComparablePhone(
                customer.phone
                ?? customer.phoneNumber
                ?? customer.phone_number,
            );

        const submittedPhone =
            normalizeComparablePhone(
                payload.phone,
            );

        if (
            !accountPhone
            || accountPhone !== submittedPhone
        ) {
            throw new ProgramsServiceError(
                'Update your customer profile with the correct phone number before registering.',

                422,

                'REGISTRATION_PHONE_MISMATCH',
            );
        }
    }
}

/* =========================================================
   POLICY VERSION VERIFICATION

   Versions must be loaded from trusted
   server configuration or published
   policy records.

   Do not obtain expected versions from
   the customer's registration body.
========================================================= */

function assertPolicyAcceptance(
    payload,
    policyContext,
) {
    if (
        payload.acceptedTerms !== true
        || payload.acceptedPrivacyPolicy
        !== true
    ) {
        throw new ProgramsServiceError(
            'Accept the terms and privacy policy before registering.',

            422,

            'PROGRAM_POLICY_ACCEPTANCE_REQUIRED',
        );
    }

    const expectedTermsVersion =
        normalizeText(
            policyContext?.termsVersion,
        );

    const expectedPrivacyVersion =
        normalizeText(
            policyContext?.privacyPolicyVersion,
        );

    if (
        !expectedTermsVersion
        || !expectedPrivacyVersion
    ) {
        throw new ProgramsServiceError(
            'The current registration policies could not be verified.',

            503,

            'PROGRAM_POLICIES_UNAVAILABLE',
        );
    }

    if (
        payload.termsVersion
        !== expectedTermsVersion

        || payload.privacyPolicyVersion
        !== expectedPrivacyVersion
    ) {
        throw new ProgramsServiceError(
            'Review and accept the current versions of the registration policies.',

            409,

            'PROGRAM_POLICY_VERSION_MISMATCH',
        );
    }
}

/* =========================================================
   REGISTRATION RESPONSE NORMALIZATION
========================================================= */

export function normalizeProgramRegistration(
    payload,
) {
    const raw =
        extractEntity(
            payload,
            'registration',
        );

    if (!raw) {
        return null;
    }

    const id =
        normalizeIdentifier(
            raw.id
            ?? raw.registrationId
            ?? raw.registration_id,
        );

    const reference =
        normalizeText(
            raw.reference
            ?? raw.registrationReference
            ?? raw.registration_reference,
        );

    if (!id) {
        throw new ProgramsServiceError(
            'An invalid registration record was received.',

            500,

            'INVALID_PROGRAM_REGISTRATION',
        );
    }

    const status =
        normalizeText(
            raw.status
            ?? raw.registrationStatus
            ?? raw.registration_status,
        ).toLowerCase();

    const paymentStatus =
        normalizeText(
            raw.paymentStatus
            ?? raw.payment_status,
        ).toLowerCase();

    const amount =
        normalizeNumber(
            raw.amount
            ?? raw.registrationFee
            ?? raw.registration_fee
            ?? raw.price,
        );

    const program =
        raw.program
            ? normalizeProgram(raw.program)
            : null;

    const programId =
        normalizeIdentifier(
            raw.programId
            ?? raw.program_id
            ?? program?.id,
        );

    const canCancel =
        CANCELLABLE_REGISTRATION_STATUSES
            .has(status)

        && (
            amount === 0
                ? [
                    'unpaid',
                    'paid',
                ].includes(paymentStatus)

                : amount !== null
                && [
                    'unpaid',
                    'failed',
                ].includes(paymentStatus)
        );

    const requiresPayment =
        amount !== null
        && amount > 0
        && status === 'pending'
        && [
            'unpaid',
            'failed',
        ].includes(paymentStatus);

    return {
        id,

        registrationId: id,

        reference,

        registrationReference:
            reference,

        programId,

        program,

        programTitle:
            normalizeText(
                raw.programTitle
                ?? raw.program_title
                ?? program?.title,
            ),

        programSlug:
            normalizeText(
                raw.programSlug
                ?? raw.program_slug
                ?? program?.slug,
            ),

        status,

        registrationStatus: status,

        paymentStatus,

        amount,

        price: amount,

        registrationFee: amount,

        currency:
            normalizeCurrency(
                raw.currency
                ?? program?.currency,
            ),

        isFree:
            amount === 0,

        requiresPayment,

        paymentRequired:
            requiresPayment,

        canPay:
            requiresPayment,

        canCancel,

        registeredAt:
            normalizeDate(
                raw.registeredAt
                ?? raw.registered_at
                ?? raw.createdAt
                ?? raw.created_at,
            ),

        confirmedAt:
            normalizeDate(
                raw.confirmedAt
                ?? raw.confirmed_at,
            ),

        cancelledAt:
            normalizeDate(
                raw.cancelledAt
                ?? raw.cancelled_at,
            ),

        completedAt:
            normalizeDate(
                raw.completedAt
                ?? raw.completed_at,
            ),

        createdAt:
            normalizeDate(
                raw.createdAt
                ?? raw.created_at,
            ),

        updatedAt:
            normalizeDate(
                raw.updatedAt
                ?? raw.updated_at,
            ),

        isMock: false,
    };
}

/* =========================================================
   REGISTER CUSTOMER FOR PROGRAM

   Arguments:
   slug          - Program slug
   customer      - Authenticated customer
   payload       - Validated registration body
   policyContext - Trusted policy versions

   Capacity, duplicate checks and final
   pricing must remain transactional
   inside the repository.
========================================================= */

export async function registerProgram(
    slug,
    customer,
    payload,
    policyContext = {},
) {
    return executeServiceOperation(
        async () => {
            const account =
                requireCustomerContext(
                    customer,
                );

            const identifier =
                validateProgramSlug(slug);

            const registrationData =
                validateRegisterProgramBody(
                    payload,
                );

            const availability =
                await getProgramAvailability(
                    identifier,
                );

            if (!availability.canRegister) {
                throw new ProgramsServiceError(
                    availability.message,

                    409,

                    availability.reason
                    || 'PROGRAM_REGISTRATION_CLOSED',
                );
            }

            assertProgramEligibility(
                account,

                availability,
            );

            assertRegistrationContact(
                account,

                registrationData,
            );

            assertPolicyAcceptance(
                registrationData,

                policyContext,
            );

            /*
             * Consent persistence is required
             * before enabling production enrollment.
             *
             * The current repository does not
             * atomically persist consent records.
             */

            if (
                process.env.NODE_ENV
                === 'production'
            ) {
                throw new ProgramsServiceError(
                    'Program registration is temporarily unavailable.',

                    503,

                    'PROGRAM_CONSENT_STORAGE_UNAVAILABLE',
                );
            }

            const createRegistration =
                resolveRepositoryMethod(
                    'createProgramRegistration',
                    'createRegistration',
                );

            const result =
                await createRegistration({
                    programId:
                        availability.programId,

                    programSlug:
                        identifier,

                    customerId:
                        account.id,
                });

            const registration =
                normalizeProgramRegistration(
                    result,
                );

            if (!registration) {
                throw new ProgramsServiceError(
                    'Program registration could not be confirmed.',

                    500,

                    'PROGRAM_REGISTRATION_FAILED',
                );
            }

            return registration;
        },
    );
}

/* =========================================================
   REGISTRATION OWNERSHIP

   Repository lookup must include both:
   - Registration identifier
   - Authenticated customer ID

   Unknown and unauthorized registrations
   produce the same 404 response.
========================================================= */

async function requireOwnedRegistration(
    identifier,
    customerId,
) {
    const registrationId =
        validateProgramRegistrationId(
            identifier,
        );

    const findRegistration =
        resolveRepositoryMethod(
            'findCustomerRegistration',
            'findProgramRegistration',
        );

    const result =
        await findRegistration(
            registrationId,

            customerId,
        );

    const raw =
        extractEntity(
            result,
            'registration',
        );

    if (!raw) {
        throw new ProgramsServiceError(
            'The requested registration was not found.',

            404,

            'PROGRAM_REGISTRATION_NOT_FOUND',
        );
    }

    const ownerId =
        normalizeIdentifier(
            raw.customerId
            ?? raw.customer_id,
        );

    if (
        ownerId !== null
        && ownerId !== customerId
    ) {
        throw new ProgramsServiceError(
            'The requested registration was not found.',

            404,

            'PROGRAM_REGISTRATION_NOT_FOUND',
        );
    }

    return normalizeProgramRegistration(
        raw,
    );
}

/* =========================================================
   REGISTRATION HISTORY FILTER SUPPORT

   Unsupported filters are not silently
   ignored or applied after pagination.
========================================================= */

function assertRegistrationFiltersSupported(
    query,
) {
    const unsupported = [];

    if (
        query.search
        && !PROGRAMS_SERVICE_CAPABILITIES
            .registrationSearch
    ) {
        unsupported.push('search');
    }

    if (
        query.sort === 'oldest'
        && !PROGRAMS_SERVICE_CAPABILITIES
            .registrationOldestFirst
    ) {
        unsupported.push('sort');
    }

    if (
        query.awaitingPayment
        && !PROGRAMS_SERVICE_CAPABILITIES
            .awaitingPaymentFilter
    ) {
        unsupported.push('status');
    }

    if (unsupported.length > 0) {
        throw new ProgramsServiceError(
            'One or more registration filters are not currently supported.',

            422,

            'UNSUPPORTED_REGISTRATION_FILTERS',

            unsupported.map(
                (field) => ({
                    field,

                    message:
                        'This filter is not currently available.',
                }),
            ),
        );
    }
}

/* =========================================================
   CUSTOMER REGISTRATION HISTORY
========================================================= */

export async function getMyPrograms(
    customer,
    options = {},
) {
    return executeServiceOperation(
        async () => {
            const account =
                requireCustomerContext(
                    customer,
                );

            const query =
                validateListCustomerRegistrationsQuery(
                    options,
                );

            assertRegistrationFiltersSupported(
                query,
            );

            const {
                search: _search,

                sort: _sort,

                awaitingPayment: _awaitingPayment,

                ...repositoryFilters
            } = query;

            const listRegistrations =
                resolveRepositoryMethod(
                    'listCustomerRegistrationsWithPagination',
                );

            const result =
                await listRegistrations(
                    account.id,

                    repositoryFilters,
                );

            const items =
                extractCollection(
                    result,

                    ['registrations', 'programs'],
                )
                    .map(
                        normalizeProgramRegistration,
                    )
                    .filter(Boolean);

            return {
                items,

                pagination:
                    normalizePagination(
                        result.pagination,

                        query,

                        items.length,
                    ),

                isMock: false,
            };
        },
    );
}

/* =========================================================
   GET INDIVIDUAL CUSTOMER REGISTRATION
========================================================= */

export async function getProgramRegistration(
    identifier,
    customer,
) {
    return executeServiceOperation(
        async () => {
            const account =
                requireCustomerContext(
                    customer,
                );

            return requireOwnedRegistration(
                identifier,

                account.id,
            );
        },
    );
}

/* =========================================================
   REGISTRATION CANCELLATION RULES
========================================================= */

function assertRegistrationCanBeCancelled(
    registration,
) {
    if (
        registration.status === 'cancelled'
    ) {
        return;
    }

    if (
        !CANCELLABLE_REGISTRATION_STATUSES
            .has(registration.status)
    ) {
        throw new ProgramsServiceError(
            'This registration cannot be cancelled.',

            409,

            'PROGRAM_REGISTRATION_NOT_CANCELLABLE',
        );
    }

    if (registration.amount === null) {
        throw new ProgramsServiceError(
            'The registration amount could not be verified.',

            409,

            'REGISTRATION_AMOUNT_UNAVAILABLE',
        );
    }

    if (
        registration.amount > 0
        && registration.paymentStatus === 'paid'
    ) {
        throw new ProgramsServiceError(
            'A paid registration requires a supported refund process.',

            409,

            'PROGRAM_REFUND_REQUIRED',
        );
    }

    if (
        !registration.canCancel
    ) {
        throw new ProgramsServiceError(
            'The registration cannot be cancelled in its current payment state.',

            409,

            'PROGRAM_CANCELLATION_UNAVAILABLE',
        );
    }
}

/* =========================================================
   CANCEL CUSTOMER REGISTRATION
========================================================= */

export async function cancelProgramRegistration(
    identifier,
    customer,
    payload = {},
) {
    return executeServiceOperation(
        async () => {
            const account =
                requireCustomerContext(
                    customer,
                );

            const cancellation =
                validateCancelProgramRegistrationBody(
                    payload,
                );

            const registration =
                await requireOwnedRegistration(
                    identifier,

                    account.id,
                );

            if (
                registration.status === 'cancelled'
            ) {
                return registration;
            }

            assertRegistrationCanBeCancelled(
                registration,
            );

            /*
             * Do not silently discard a
             * customer-supplied cancellation
             * reason.
             */

            if (
                cancellation.reason
                && !PROGRAMS_SERVICE_CAPABILITIES
                    .persistentCancellationReason
            ) {
                throw new ProgramsServiceError(
                    'Cancellation reasons cannot currently be stored. Submit the cancellation without an optional reason.',

                    422,

                    'CANCELLATION_REASON_UNSUPPORTED',
                );
            }

            const cancelRegistration =
                resolveRepositoryMethod(
                    'cancelProgramRegistration',
                    'cancelRegistration',
                );

            const result =
                await cancelRegistration(
                    registration.id,

                    account.id,
                );

            const updated =
                normalizeProgramRegistration(
                    result,
                );

            if (
                !updated
                || updated.status !== 'cancelled'
            ) {
                throw new ProgramsServiceError(
                    'The registration cancellation could not be confirmed.',

                    500,

                    'PROGRAM_CANCELLATION_FAILED',
                );
            }

            return updated;
        },
    );
}

/* =========================================================
   PAYMENT RESPONSE NORMALIZATION
========================================================= */

export function normalizeProgramPayment(
    payload,
) {
    const raw =
        extractEntity(
            payload,
            'payment',
        );

    if (!raw) {
        return null;
    }

    const id =
        normalizeIdentifier(
            raw.id
            ?? raw.paymentId
            ?? raw.payment_id,
        );

    const reference =
        normalizeText(
            raw.reference
            ?? raw.paymentReference
            ?? raw.payment_reference,
        );

    if (!id && !reference) {
        throw new ProgramsServiceError(
            'An invalid program payment was received.',

            500,

            'INVALID_PROGRAM_PAYMENT',
        );
    }

    const method =
        normalizeText(raw.method)
            .toLowerCase();

    const isTest =
        normalizeBoolean(
            raw.isTest
            ?? raw.is_test,
        );

    if (
        method !== 'sandbox'
        || !isTest
    ) {
        throw new ProgramsServiceError(
            'The payment is not a verified sandbox transaction.',

            500,

            'INVALID_SANDBOX_PAYMENT',
        );
    }

    const status =
        normalizeText(raw.status)
            .toLowerCase();

    const amount =
        normalizeNumber(raw.amount);

    if (amount === null) {
        throw new ProgramsServiceError(
            'The stored payment amount is invalid.',

            500,

            'INVALID_PROGRAM_PAYMENT_AMOUNT',
        );
    }

    return {
        id:
            id ?? reference,

        paymentId:
            id ?? reference,

        reference,

        paymentReference:
            reference,

        registrationId:
            normalizeIdentifier(
                raw.registrationId
                ?? raw.registration_id
                ?? raw.programRegistrationId
                ?? raw.program_registration_id,
            ),

        provider: 'sandbox',

        method: 'sandbox',

        status,

        amount,

        currency:
            normalizeCurrency(
                raw.currency,
            ),

        isTest: true,

        isSandbox: true,

        isSimulated: true,

        isMock: false,

        receiptNumber:
            normalizeText(
                raw.receiptNumber
                ?? raw.receipt_number,
            ),

        message:
            'Sandbox payment only. No real funds have been transferred.',

        createdAt:
            normalizeDate(
                raw.createdAt
                ?? raw.created_at,
            ),

        completedAt:
            normalizeDate(
                raw.completedAt
                ?? raw.completed_at,
            ),

        paidAt:
            normalizeDate(
                raw.paidAt
                ?? raw.paid_at
                ?? raw.completedAt
                ?? raw.completed_at,
            ),

        updatedAt:
            normalizeDate(
                raw.updatedAt
                ?? raw.updated_at,
            ),
    };
}

/* =========================================================
   SANDBOX PAYMENT MODE

   Sandbox payment operations must never
   invoke a live payment provider.
========================================================= */

function assertSandboxPaymentMode() {
    if (
        !PROGRAMS_SERVICE_CAPABILITIES
            .sandboxPayments
    ) {
        throw new ProgramsServiceError(
            'Program payments are unavailable.',

            503,

            'PROGRAM_PAYMENTS_DISABLED',
        );
    }

    if (
        process.env.NODE_ENV === 'production'
    ) {
        throw new ProgramsServiceError(
            'Simulated payments are not available in production.',

            503,

            'SANDBOX_PAYMENT_UNAVAILABLE',
        );
    }
}

/* =========================================================
   PAYMENT ELIGIBILITY
========================================================= */

function assertRegistrationCanBePaid(
    registration,
) {
    if (
        registration.status !== 'pending'
    ) {
        throw new ProgramsServiceError(
            'This registration is not awaiting payment.',

            409,

            'PROGRAM_REGISTRATION_NOT_PAYABLE',
        );
    }

    if (
        registration.amount === null
    ) {
        throw new ProgramsServiceError(
            'The registration amount could not be verified.',

            409,

            'REGISTRATION_AMOUNT_UNAVAILABLE',
        );
    }

    if (
        registration.amount === 0
    ) {
        throw new ProgramsServiceError(
            'This program does not require payment.',

            409,

            'PROGRAM_PAYMENT_NOT_REQUIRED',
        );
    }

    if (
        PAYMENT_BLOCKING_STATUSES.has(
            registration.paymentStatus,
        )
    ) {
        throw new ProgramsServiceError(
            'Check the existing payment before creating another payment.',

            409,

            'PROGRAM_PAYMENT_ALREADY_EXISTS',
        );
    }

    if (
        ![
            'unpaid',
            'failed',
        ].includes(
            registration.paymentStatus,
        )
    ) {
        throw new ProgramsServiceError(
            'The registration payment state is invalid.',

            409,

            'INVALID_REGISTRATION_PAYMENT_STATE',
        );
    }
}

/* =========================================================
   INITIATE PROGRAM PAYMENT

   Frontend compatibility:
   method: "mpesa"

   Actual backend method:
   method: "sandbox"

   No live STK push is performed.
   The phone number is not forwarded to
   an external payment provider.
========================================================= */

export async function initiateProgramPayment(
    identifier,
    customer,
    payload = {},
) {
    return executeServiceOperation(
        async () => {
            const account =
                requireCustomerContext(
                    customer,
                );

            const paymentData =
                validateCreateRegistrationPaymentBody(
                    payload,
                );

            assertSandboxPaymentMode();

            const registration =
                await requireOwnedRegistration(
                    identifier,

                    account.id,
                );

            assertRegistrationCanBePaid(
                registration,
            );

            const createPayment =
                resolveRepositoryMethod(
                    'createRegistrationPayment',
                    'createProgramRegistrationPayment',
                );

            const result =
                await createPayment({
                    registrationId:
                        registration.id,

                    customerId:
                        account.id,

                    method: 'sandbox',
                });

            const payment =
                normalizeProgramPayment(
                    result,
                );

            if (!payment) {
                throw new ProgramsServiceError(
                    'The sandbox payment could not be confirmed.',

                    500,

                    'PROGRAM_PAYMENT_CREATION_FAILED',
                );
            }

            if (
                payment.registrationId
                !== registration.id

                || payment.amount
                !== registration.amount

                || payment.currency
                !== registration.currency
            ) {
                throw new ProgramsServiceError(
                    'The payment does not match the registration.',

                    500,

                    'PROGRAM_PAYMENT_INTEGRITY_ERROR',
                );
            }

            return {
                ...payment,

                requestedMethod:
                    paymentData.method,

                actualMethod: 'sandbox',

                message:
                    'This is a simulated payment. No M-Pesa request was sent and no real funds were transferred.',
            };
        },
    );
}

/* =========================================================
   GET REGISTRATION PAYMENT STATUS

   Repository integration assumption:
   Payment lookup accepts registration ID
   and authenticated customer ID.
========================================================= */

export async function getProgramPaymentStatus(
    identifier,
    customer,
) {
    return executeServiceOperation(
        async () => {
            const account =
                requireCustomerContext(
                    customer,
                );

            const registration =
                await requireOwnedRegistration(
                    identifier,

                    account.id,
                );

            const findPayment =
                resolveRepositoryMethod(
                    'getRegistrationPaymentStatus',
                    'findLatestRegistrationPayment',
                    'getProgramPaymentStatus',
                );

            const result =
                await findPayment(
                    registration.id,

                    account.id,
                );

            if (!result) {
                throw new ProgramsServiceError(
                    'No payment was found for this registration.',

                    404,

                    'PROGRAM_PAYMENT_NOT_FOUND',
                );
            }

            const payment =
                normalizeProgramPayment(
                    result,
                );

            if (
                !payment
                || payment.registrationId
                !== registration.id
            ) {
                throw new ProgramsServiceError(
                    'No payment was found for this registration.',

                    404,

                    'PROGRAM_PAYMENT_NOT_FOUND',
                );
            }

            return payment;
        },
    );
}

/* =========================================================
   PROGRAM SORT OPTIONS
========================================================= */

export function getProgramSortOptions() {
    return PROGRAM_SORT_OPTIONS.map(
        (value) => ({
            value,

            label: createLabel(value),
        }),
    );
}

/* =========================================================
   REGISTRATION STATUS LABELS
========================================================= */

export function getRegistrationStatusLabel(
    status,
) {
    const value =
        normalizeText(status)
            .toLowerCase();

    const labels = {
        pending: 'Pending',

        pending_payment:
            'Awaiting payment',

        confirmed: 'Confirmed',

        registered: 'Registered',

        cancelled: 'Cancelled',

        completed: 'Completed',
    };

    return Object.hasOwn(labels, value)
        ? labels[value]
        : createLabel(value);
}

/* =========================================================
   PAYMENT STATUS LABELS
========================================================= */

export function getProgramPaymentStatusLabel(
    status,
) {
    const value =
        normalizeText(status)
            .toLowerCase();

    const labels = {
        unpaid: 'Unpaid',

        pending: 'Pending',

        paid: 'Paid',

        completed: 'Completed',

        failed: 'Failed',

        cancelled: 'Cancelled',

        refunded: 'Refunded',
    };

    return Object.hasOwn(labels, value)
        ? labels[value]
        : createLabel(value);
}

/* =========================================================
   SERVICE CAPABILITIES

   This is configuration information,
   not a database connectivity check.
========================================================= */

export function getProgramsServiceStatus() {
    const production =
        process.env.NODE_ENV === 'production';

    return {
        module: 'programs',

        mode:
            production
                ? 'production'
                : 'development',

        capabilities: {
            ...PROGRAMS_SERVICE_CAPABILITIES,

            registration:
                !production,

            sandboxPayments:
                !production,
        },

        paymentMode:
            production
                ? 'disabled'
                : 'sandbox',

        livePaymentsEnabled: false,

        databaseVerified: false,

        testingCompleted: false,
    };
}

/* =========================================================
   COMPATIBILITY ALIASES
========================================================= */

export {
    getPrograms
    as listPrograms,

    getProgramBySlug
    as getProgram,

    getPrograms
    as getPublicPrograms,

    getOpenPrograms
    as getAvailablePrograms,

    registerProgram
    as registerForProgram,

    registerProgram
    as createProgramRegistration,

    getMyPrograms
    as getMyProgramRegistrations,

    getMyPrograms
    as listCustomerRegistrations,

    getProgramRegistration
    as getRegistration,

    cancelProgramRegistration
    as cancelRegistration,

    initiateProgramPayment
    as createRegistrationPayment,

    initiateProgramPayment
    as createProgramPayment,

    getProgramPaymentStatus
    as getRegistrationPaymentStatus,

    normalizeProgramRegistration
    as normalizeRegistration,

    normalizeProgramPayment
    as normalizePayment,
};

/* =========================================================
   DEFAULT SERVICE EXPORT
========================================================= */

const programsService = Object.freeze({
    PROGRAMS_SERVICE_LIMITS,

    PROGRAMS_SERVICE_CAPABILITIES,

    /* -------------------------------------------------
       RESPONSE NORMALIZATION
    ------------------------------------------------- */

    normalizeProgram,

    normalizePrograms,

    normalizeProgramCategory,

    normalizeProgramDeliveryFormat,

    normalizeProgramAvailability,

    normalizeProgramRegistration,

    normalizeProgramPayment,

    isPublicProgram,

    /* -------------------------------------------------
       PUBLIC PROGRAM DISCOVERY
    ------------------------------------------------- */

    getPrograms,

    getProgramBySlug,

    getProgramById,

    getFeaturedPrograms,

    getUpcomingPrograms,

    getFreePrograms,

    searchPrograms,

    getProgramsByCategory,

    getProgramsByDeliveryFormat,

    getProgramsByLocation,

    getProgramsByPriceRange,

    getOpenPrograms,

    getRelatedPrograms,

    getProgramAvailability,

    /* -------------------------------------------------
       PROGRAM LOOKUPS
    ------------------------------------------------- */

    getProgramCategories,

    getProgramDeliveryFormats,

    getProgramLookups,

    getProgramSortOptions,

    /* -------------------------------------------------
       CUSTOMER REGISTRATIONS
    ------------------------------------------------- */

    registerProgram,

    getMyPrograms,

    getProgramRegistration,

    cancelProgramRegistration,

    /* -------------------------------------------------
       SANDBOX PAYMENTS
    ------------------------------------------------- */

    initiateProgramPayment,

    getProgramPaymentStatus,

    /* -------------------------------------------------
       LABELS AND CAPABILITIES
    ------------------------------------------------- */

    getRegistrationStatusLabel,

    getProgramPaymentStatusLabel,

    getProgramsServiceStatus,

    /* -------------------------------------------------
       COMPATIBILITY ALIASES
    ------------------------------------------------- */

    listPrograms:
        getPrograms,

    getProgram:
        getProgramBySlug,

    getPublicPrograms:
        getPrograms,

    getAvailablePrograms:
        getOpenPrograms,

    registerForProgram:
        registerProgram,

    createProgramRegistration:
        registerProgram,

    getMyProgramRegistrations:
        getMyPrograms,

    listCustomerRegistrations:
        getMyPrograms,

    getRegistration:
        getProgramRegistration,

    cancelRegistration:
        cancelProgramRegistration,

    createRegistrationPayment:
        initiateProgramPayment,

    createProgramPayment:
        initiateProgramPayment,

    getRegistrationPaymentStatus:
        getProgramPaymentStatus,

    normalizeRegistration:
        normalizeProgramRegistration,

    normalizePayment:
        normalizeProgramPayment,
});

export default programsService;
