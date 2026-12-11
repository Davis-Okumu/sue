

import {
    apiGet,
    apiPost,
    ApiError,
    USE_MOCK_DATA,
} from './api.js'

import {
    programs,
    programCategories,
    programDeliveryFormats,
} from '../data/programs.js'

import {
    appConfig,
    programsConfig,
} from '../config/env.js'

/* =========================================================
   CONFIGURATION
   ========================================================= */

const DEFAULT_CURRENCY = appConfig.currency
const DEFAULT_PAGE_SIZE = programsConfig.pageSize
const MAX_PAGE_SIZE = 100

const ENDPOINTS = {
    programs: '/programs',
    categories: '/programs/categories',
    deliveryFormats: '/programs/delivery-formats',
    registrations: '/program-registrations',
    myRegistrations: '/account/programs',

    program: (slug) =>
        `/programs/${encodeURIComponent(slug)}`,

    programById: (id) =>
        `/programs/id/${encodeURIComponent(id)}`,

    related: (slug) =>
        `/programs/${encodeURIComponent(slug)}/related`,

    availability: (slug) =>
        `/programs/${encodeURIComponent(slug)}/availability`,

    register: (slug) =>
        `/programs/${encodeURIComponent(slug)}/register`,

    registration: (id) =>
        `/program-registrations/${encodeURIComponent(id)}`,

    cancelRegistration: (id) =>
        `/program-registrations/${encodeURIComponent(id)}/cancel`,

    registrationPayment: (id) =>
        `/program-registrations/${encodeURIComponent(id)}/payments`,

    paymentStatus: (id) =>
        `/program-registrations/${encodeURIComponent(id)}/payment-status`,
}

const SORT_OPTIONS = [
    'featured',
    'newest',
    'upcoming',
    'price_asc',
    'price_desc',
    'title_asc',
    'title_desc',
    'duration_asc',
]

const DELIVERY_FORMATS = [
    'online',
    'in_person',
    'hybrid',
]

const UNAVAILABLE_STATUSES = [
    'draft',
    'archived',
    'inactive',
    'deleted',
    'cancelled',
]

const CLOSED_REGISTRATION_STATUSES = [
    ...UNAVAILABLE_STATUSES,
    'completed',
    'closed',
    'sold_out',
    'coming_soon',
]

/* =========================================================
   ERROR HELPERS
   ========================================================= */

function createError(
    message,
    status = 400,
    code = 'PROGRAM_ERROR',
    details = null
) {
    return new ApiError(message, {
        status,
        code,
        details,
    })
}

function requireServerMode() {
    if (USE_MOCK_DATA) {
        throw createError(
            'This operation requires a connected backend.',
            503,
            'MOCK_PROGRAM_SERVER_DISABLED'
        )
    }
}

/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function clone(value) {
    if (value === undefined || value === null) {
        return value
    }

    return JSON.parse(JSON.stringify(value))
}

function normalizeText(value) {
    return value === undefined || value === null
        ? ''
        : String(value).trim()
}

function normalizeIdentifier(value, field = 'identifier') {
    const identifier = normalizeText(value)

    if (!identifier || identifier.length > 200) {
        throw createError(
            `A valid ${field} is required.`,
            400,
            'INVALID_IDENTIFIER'
        )
    }

    return identifier
}

function normalizeNumber(value) {
    if (
        value === null ||
        value === undefined ||
        value === '' ||
        typeof value === 'boolean'
    ) {
        return null
    }

    const number = Number(value)

    return Number.isFinite(number)
        ? number
        : null
}

function normalizePrice(value) {
    const number = normalizeNumber(value)

    return number !== null && number >= 0
        ? number
        : null
}

function normalizeInteger(value) {
    const number = normalizeNumber(value)

    return number !== null &&
        Number.isInteger(number) &&
        number >= 0
        ? number
        : null
}

function normalizePositiveInteger(
    value,
    fallback,
    maximum = Number.MAX_SAFE_INTEGER
) {
    const number = normalizeInteger(value)

    if (number === null || number < 1) {
        return fallback
    }

    return Math.min(number, maximum)
}

function normalizeBoolean(value, fallback = false) {
    if ([true, 1, '1', 'true'].includes(value)) {
        return true
    }

    if ([false, 0, '0', 'false'].includes(value)) {
        return false
    }

    return fallback
}

function normalizeOptionalBoolean(value) {
    if ([true, 1, '1', 'true'].includes(value)) {
        return true
    }

    if ([false, 0, '0', 'false'].includes(value)) {
        return false
    }

    return undefined
}

function normalizeSlug(value) {
    return normalizeText(value)
        .toLowerCase()
        .replace(/[\s_]+/g, '-')
}

function normalizeDeliveryFormat(value) {
    const format = normalizeText(
        typeof value === 'object'
            ? value?.value ?? value?.slug ?? value?.name
            : value
    )
        .toLowerCase()
        .replace(/[\s-]+/g, '_')

    return format
}

function normalizeCurrency(value) {
    const currency = normalizeText(value).toUpperCase()

    return /^[A-Z]{3}$/.test(currency)
        ? currency
        : DEFAULT_CURRENCY
}

function normalizeDate(value) {
    if (!value) {
        return null
    }

    const date = new Date(value)

    return Number.isNaN(date.getTime())
        ? null
        : date.toISOString()
}

function getDateTimestamp(value) {
    if (!value) {
        return null
    }

    const timestamp = new Date(value).getTime()

    return Number.isFinite(timestamp)
        ? timestamp
        : null
}

function getDisplayName(value) {
    if (value && typeof value === 'object') {
        return normalizeText(
            value.name ??
            value.title ??
            value.label
        )
    }

    return normalizeText(value)
}

function normalizeArray(value) {
    return Array.isArray(value)
        ? value
        : []
}

function compactObject(value) {
    return Object.fromEntries(
        Object.entries(value).filter(
            ([, item]) =>
                item !== undefined &&
                item !== null &&
                item !== ''
        )
    )
}

/* =========================================================
   REQUEST OPTIONS
   ========================================================= */

function getRequestOptions(options = {}) {
    const headers = {
        ...(options.headers ?? {}),
    }

    const idempotencyKey = normalizeText(
        options.idempotencyKey
    )

    if (idempotencyKey) {
        headers['Idempotency-Key'] = idempotencyKey
    }

    return {
        signal: options.signal,
        headers,
    }
}

function getMutationOptions(options = {}) {
    const key = normalizeText(options.idempotencyKey)

    if (!key || key.length > 200) {
        throw createError(
            'A valid idempotency key is required.',
            400,
            'IDEMPOTENCY_KEY_REQUIRED'
        )
    }

    return getRequestOptions(options)
}

/* =========================================================
   MOCK REQUEST CANCELLATION
   ========================================================= */

function checkCancellation(signal) {
    if (signal?.aborted) {
        throw new DOMException(
            'The request was cancelled.',
            'AbortError'
        )
    }
}

async function resolveMock(value, options = {}) {
    checkCancellation(options.signal)

    await Promise.resolve()

    checkCancellation(options.signal)

    return clone(value)
}

/* =========================================================
   PROGRAM NORMALIZATION
   ========================================================= */

function normalizeProgram(payload) {
    const raw = payload?.program ?? payload

    if (!raw || typeof raw !== 'object') {
        throw createError(
            'Invalid program information received.',
            502,
            'INVALID_PROGRAM_RESPONSE'
        )
    }

    const id =
        raw.id ??
        raw.publicId ??
        raw.public_id ??
        null

    const title = normalizeText(
        raw.title ?? raw.name
    )

    const slug = normalizeText(raw.slug)

    if (!title || !slug) {
        throw createError(
            'The program response is missing required information.',
            502,
            'INVALID_PROGRAM_RESPONSE'
        )
    }

    const deliveryFormat = normalizeDeliveryFormat(
        raw.deliveryFormat ??
        raw.delivery_format ??
        raw.format
    )

    return {
        ...raw,

        id: id ?? slug,
        slug,
        title,

        category: raw.category ?? null,

        shortDescription: normalizeText(
            raw.shortDescription ??
            raw.short_description ??
            raw.summary
        ),

        description: normalizeText(raw.description),

        coverImage:
            raw.coverImage ??
            raw.cover_image ??
            raw.image ??
            raw.imageUrl ??
            null,

        imageAlt: normalizeText(
            raw.imageAlt ??
            raw.image_alt ??
            title
        ),

        images: normalizeArray(raw.images),

        duration: raw.duration ?? null,

        durationMinutes: normalizeInteger(
            raw.durationMinutes ??
            raw.duration_minutes
        ),

        deliveryFormat,

        location: raw.location ?? null,

        facilitator: raw.facilitator ?? null,

        price: normalizePrice(
            raw.price ??
            raw.registrationFee ??
            raw.registration_fee
        ),

        originalPrice: normalizePrice(
            raw.originalPrice ??
            raw.original_price
        ),

        currency: normalizeCurrency(raw.currency),

        startDate: normalizeDate(
            raw.startDate ??
            raw.start_date
        ),

        endDate: normalizeDate(
            raw.endDate ??
            raw.end_date
        ),

        registrationDeadline: normalizeDate(
            raw.registrationDeadline ??
            raw.registration_deadline
        ),

        capacity: normalizeInteger(raw.capacity),

        remainingSlots: normalizeInteger(
            raw.remainingSlots ??
            raw.remaining_slots ??
            raw.availableSlots
        ),

        registrationOpen: normalizeBoolean(
            raw.registrationOpen ??
            raw.registration_open
        ),

        isFeatured: normalizeBoolean(
            raw.isFeatured ??
            raw.is_featured
        ),

        status: normalizeText(
            raw.status
        ).toLowerCase(),

        objectives: normalizeArray(raw.objectives),

        curriculum: normalizeArray(raw.curriculum),

        requirements: normalizeArray(
            raw.requirements ??
            raw.prerequisites
        ),

        benefits: normalizeArray(raw.benefits),

        schedule: normalizeArray(raw.schedule),

        minimumAge: normalizeInteger(
            raw.minimumAge ??
            raw.minimum_age
        ),

        guardianConsentRequired: normalizeBoolean(
            raw.guardianConsentRequired ??
            raw.guardian_consent_required
        ),

        createdAt: normalizeDate(
            raw.createdAt ??
            raw.created_at
        ),

        updatedAt: normalizeDate(
            raw.updatedAt ??
            raw.updated_at
        ),
    }
}

/* =========================================================
   COLLECTION NORMALIZATION
   ========================================================= */

function extractCollection(payload, keys = []) {
    if (Array.isArray(payload)) {
        return payload
    }

    if (!payload || typeof payload !== 'object') {
        throw createError(
            'Invalid collection response received.',
            502,
            'INVALID_COLLECTION_RESPONSE'
        )
    }

    const collectionKeys = [
        ...keys,
        'items',
        'results',
        'collection',
    ]

    for (const key of collectionKeys) {
        if (Array.isArray(payload[key])) {
            return payload[key]
        }
    }

    throw createError(
        'The response does not contain a valid collection.',
        502,
        'INVALID_COLLECTION_RESPONSE'
    )
}

function normalizePagination(payload, query, itemCount) {
    const raw =
        payload?.pagination ??
        payload?.meta?.pagination ??
        null

    if (!raw) {
        return null
    }

    const page = normalizePositiveInteger(
        raw.page ?? raw.currentPage,
        query.page
    )

    const limit = normalizePositiveInteger(
        raw.limit ?? raw.pageSize ?? raw.perPage,
        query.limit,
        MAX_PAGE_SIZE
    )

    const total = normalizeInteger(
        raw.total ??
        raw.totalItems ??
        raw.totalCount
    )

    const totalPages =
        normalizeInteger(raw.totalPages) ??
        (
            total !== null
                ? Math.ceil(total / limit)
                : null
        )

    return {
        page,
        currentPage: page,

        limit,
        pageSize: limit,

        total,
        totalItems: total,
        totalPages,

        itemCount,

        hasNextPage: normalizeBoolean(
            raw.hasNextPage ??
            raw.hasNext,
            totalPages !== null && page < totalPages
        ),

        hasPreviousPage: normalizeBoolean(
            raw.hasPreviousPage ??
            raw.hasPrevious,
            page > 1
        ),
    }
}

function normalizeProgramCollection(payload, query) {
    const items = extractCollection(
        payload,
        ['programs']
    ).map(normalizeProgram)

    return {
        items,

        pagination: normalizePagination(
            payload,
            query,
            items.length
        ),
    }
}

/* =========================================================
   PROGRAM QUERY NORMALIZATION
   ========================================================= */

function normalizeProgramQuery(options = {}) {
    const minPrice = normalizePrice(options.minPrice)
    const maxPrice = normalizePrice(options.maxPrice)

    if (
        minPrice !== null &&
        maxPrice !== null &&
        minPrice > maxPrice
    ) {
        throw createError(
            'Minimum price cannot exceed maximum price.',
            400,
            'INVALID_PRICE_RANGE'
        )
    }

    const requestedSort = normalizeText(options.sort)

    const requestedFormat = normalizeDeliveryFormat(
        options.deliveryFormat ??
        options.format
    )

    if (
        requestedFormat &&
        !DELIVERY_FORMATS.includes(requestedFormat)
    ) {
        throw createError(
            'Invalid program delivery format.',
            400,
            'INVALID_DELIVERY_FORMAT'
        )
    }

    return compactObject({
        page: normalizePositiveInteger(
            options.page,
            1
        ),

        limit: normalizePositiveInteger(
            options.limit ?? options.pageSize,
            DEFAULT_PAGE_SIZE,
            MAX_PAGE_SIZE
        ),

        search: normalizeText(
            options.search ?? options.query
        ).slice(0, 200),

        category: normalizeText(options.category),

        deliveryFormat: requestedFormat,

        location: normalizeText(options.location),

        duration: normalizeText(options.duration),

        minPrice,
        maxPrice,

        featured: normalizeOptionalBoolean(
            options.featured ?? options.isFeatured
        ),

        registrationOpen: normalizeOptionalBoolean(
            options.registrationOpen ??
            options.open
        ),

        upcoming: normalizeOptionalBoolean(
            options.upcoming
        ),

        free: normalizeOptionalBoolean(
            options.free
        ),

        sort: SORT_OPTIONS.includes(requestedSort)
            ? requestedSort
            : 'featured',
    })
}

/* =========================================================
   MOCK PROGRAM AVAILABILITY
   ========================================================= */

function calculateMockAvailability(program) {
    const deadline = getDateTimestamp(
        program.registrationDeadline
    )

    const endDate = getDateTimestamp(
        program.endDate
    )

    const deadlinePassed =
        deadline !== null &&
        deadline <= Date.now()

    const programEnded =
        endDate !== null &&
        endDate <= Date.now()

    const soldOut =
        program.remainingSlots !== null &&
        program.remainingSlots <= 0

    const unavailable = CLOSED_REGISTRATION_STATUSES
        .includes(program.status)

    const canRegister =
        program.registrationOpen === true &&
        !deadlinePassed &&
        !programEnded &&
        !soldOut &&
        !unavailable &&
        program.price !== null

    let reason = null

    if (soldOut) {
        reason = 'PROGRAM_FULL'
    } else if (deadlinePassed) {
        reason = 'REGISTRATION_DEADLINE_PASSED'
    } else if (programEnded) {
        reason = 'PROGRAM_COMPLETED'
    } else if (program.price === null) {
        reason = 'REGISTRATION_FEE_UNAVAILABLE'
    } else if (!canRegister) {
        reason = 'REGISTRATION_CLOSED'
    }

    return {
        programId: program.id,
        slug: program.slug,

        canRegister,
        registrationOpen: canRegister,
        isOpen: canRegister,

        status: program.status,

        capacity: program.capacity,
        remainingSlots: program.remainingSlots,

        registrationDeadline:
            program.registrationDeadline,

        price: program.price,
        registrationFee: program.price,
        currency: program.currency,

        minimumAge: program.minimumAge,

        guardianConsentRequired:
            program.guardianConsentRequired,

        reason,

        isMock: true,
    }
}

/* =========================================================
   MOCK PROGRAM FILTERING
   ========================================================= */

function getVisibleMockPrograms() {
    return programs
        .map(normalizeProgram)
        .filter(
            (program) =>
                !UNAVAILABLE_STATUSES.includes(
                    program.status
                )
        )
}

function matchesCategory(program, category) {
    const requested = normalizeSlug(category)

    const values = [
        getDisplayName(program.category),
        program.category?.slug,
        program.category?.id,
        program.categoryId,
        program.category_id,
    ]

    return values.some(
        (value) => normalizeSlug(value) === requested
    )
}

function matchesSearch(program, search) {
    const query = normalizeText(search).toLowerCase()

    const searchable = [
        program.title,
        program.slug,
        getDisplayName(program.category),
        program.shortDescription,
        program.description,
        program.deliveryFormat,
        getDisplayName(program.location),
        getDisplayName(program.facilitator),
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()

    return query
        .split(/\s+/)
        .every((word) => searchable.includes(word))
}

function filterMockPrograms(items, query) {
    return items.filter((program) => {
        if (
            query.search &&
            !matchesSearch(program, query.search)
        ) {
            return false
        }

        if (
            query.category &&
            !matchesCategory(program, query.category)
        ) {
            return false
        }

        if (
            query.deliveryFormat &&
            program.deliveryFormat !== query.deliveryFormat
        ) {
            return false
        }

        if (
            query.location &&
            !getDisplayName(program.location)
                .toLowerCase()
                .includes(query.location.toLowerCase())
        ) {
            return false
        }

        if (
            query.duration &&
            normalizeText(program.duration).toLowerCase() !==
            query.duration.toLowerCase()
        ) {
            return false
        }

        if (
            query.minPrice !== undefined &&
            (
                program.price === null ||
                program.price < query.minPrice
            )
        ) {
            return false
        }

        if (
            query.maxPrice !== undefined &&
            (
                program.price === null ||
                program.price > query.maxPrice
            )
        ) {
            return false
        }

        if (
            query.featured !== undefined &&
            program.isFeatured !== query.featured
        ) {
            return false
        }

        if (query.registrationOpen !== undefined) {
            const availability =
                calculateMockAvailability(program)

            if (
                availability.canRegister !==
                query.registrationOpen
            ) {
                return false
            }
        }

        if (query.free !== undefined) {
            const isFree = program.price === 0

            if (
                program.price === null ||
                isFree !== query.free
            ) {
                return false
            }
        }

        if (query.upcoming !== undefined) {
            const start = getDateTimestamp(
                program.startDate
            )

            const upcoming =
                start !== null &&
                start > Date.now()

            if (upcoming !== query.upcoming) {
                return false
            }
        }

        return true
    })
}

/* =========================================================
   MOCK PROGRAM SORTING
   ========================================================= */

function compareNullableNumbers(a, b, descending = false) {
    if (a === null && b === null) {
        return 0
    }

    if (a === null) {
        return 1
    }

    if (b === null) {
        return -1
    }

    return descending ? b - a : a - b
}

function sortMockPrograms(items, sort) {
    return [...items].sort((a, b) => {
        switch (sort) {
            case 'price_asc':
                return compareNullableNumbers(
                    a.price,
                    b.price
                )

            case 'price_desc':
                return compareNullableNumbers(
                    a.price,
                    b.price,
                    true
                )

            case 'title_asc':
                return a.title.localeCompare(b.title)

            case 'title_desc':
                return b.title.localeCompare(a.title)

            case 'newest':
                return compareNullableNumbers(
                    getDateTimestamp(a.createdAt),
                    getDateTimestamp(b.createdAt),
                    true
                )

            case 'upcoming':
                return compareNullableNumbers(
                    getDateTimestamp(a.startDate),
                    getDateTimestamp(b.startDate)
                )

            case 'duration_asc':
                return compareNullableNumbers(
                    a.durationMinutes,
                    b.durationMinutes
                )

            case 'featured':
            default:
                return (
                    Number(b.isFeatured) -
                    Number(a.isFeatured)
                )
        }
    })
}

/* =========================================================
   MOCK PAGINATION
   ========================================================= */

function paginateMockPrograms(items, query) {
    const total = items.length

    const totalPages = Math.ceil(
        total / query.limit
    )

    const start = (query.page - 1) * query.limit

    const pageItems = items.slice(
        start,
        start + query.limit
    )

    return {
        items: pageItems,

        pagination: {
            page: query.page,
            currentPage: query.page,

            limit: query.limit,
            pageSize: query.limit,

            total,
            totalItems: total,
            totalPages,

            itemCount: pageItems.length,

            hasNextPage: query.page < totalPages,

            hasPreviousPage: query.page > 1,
        },
    }
}

/* =========================================================
   MOCK PROGRAM LOOKUP
   ========================================================= */

function findMockProgramBySlug(slug) {
    const program = getVisibleMockPrograms().find(
        (item) => item.slug === slug
    )

    if (!program) {
        throw createError(
            'The requested program was not found.',
            404,
            'PROGRAM_NOT_FOUND'
        )
    }

    return program
}

function findMockProgramById(id) {
    const program = getVisibleMockPrograms().find(
        (item) => String(item.id) === String(id)
    )

    if (!program) {
        throw createError(
            'The requested program was not found.',
            404,
            'PROGRAM_NOT_FOUND'
        )
    }

    return program
}

/* =========================================================
   GET PROGRAMS
   ========================================================= */

export async function getPrograms(options = {}) {
    const query = normalizeProgramQuery(options)

    if (USE_MOCK_DATA) {
        const visible = getVisibleMockPrograms()

        const filtered = filterMockPrograms(
            visible,
            query
        )

        const sorted = sortMockPrograms(
            filtered,
            query.sort
        )

        return resolveMock(
            paginateMockPrograms(sorted, query),
            options
        )
    }

    const response = await apiGet(
        ENDPOINTS.programs,
        {
            ...getRequestOptions(options),
            params: query,
        }
    )

    return normalizeProgramCollection(
        response,
        query
    )
}

/* =========================================================
   FEATURED PROGRAMS
   ========================================================= */

export async function getFeaturedPrograms(
    limit = programsConfig.featuredLimit,
    options = {}
) {
    const response = await getPrograms({
        ...options,
        page: 1,

        limit: normalizePositiveInteger(
            limit,
            3,
            20
        ),

        featured: true,
        sort: 'featured',
    })

    return response.items
}

/* =========================================================
   UPCOMING PROGRAMS
   ========================================================= */

export async function getUpcomingPrograms(
    limit = 6,
    options = {}
) {
    const response = await getPrograms({
        ...options,
        page: 1,

        limit: normalizePositiveInteger(
            limit,
            6,
            MAX_PAGE_SIZE
        ),

        upcoming: true,
        sort: 'upcoming',
    })

    return response.items
}

/* =========================================================
   OPEN AND FREE PROGRAMS
   ========================================================= */

export function getOpenPrograms(options = {}) {
    return getPrograms({
        ...options,
        registrationOpen: true,
    })
}

export function getFreePrograms(options = {}) {
    return getPrograms({
        ...options,
        free: true,
    })
}

/* =========================================================
   PROGRAM DETAILS
   ========================================================= */

export async function getProgramBySlug(
    slug,
    options = {}
) {
    const identifier = normalizeIdentifier(
        slug,
        'program slug'
    )

    if (USE_MOCK_DATA) {
        return resolveMock(
            findMockProgramBySlug(identifier),
            options
        )
    }

    const response = await apiGet(
        ENDPOINTS.program(identifier),
        getRequestOptions(options)
    )

    return normalizeProgram(response)
}

export async function getProgramById(
    id,
    options = {}
) {
    const identifier = normalizeIdentifier(
        id,
        'program ID'
    )

    if (USE_MOCK_DATA) {
        return resolveMock(
            findMockProgramById(identifier),
            options
        )
    }

    const response = await apiGet(
        ENDPOINTS.programById(identifier),
        getRequestOptions(options)
    )

    return normalizeProgram(response)
}

/* =========================================================
   PROGRAM CATEGORIES
   ========================================================= */

function normalizeCategory(raw) {
    const name = getDisplayName(raw)

    if (!name) {
        return null
    }

    const slug = normalizeText(
        raw?.slug
    ) || normalizeSlug(name)

    return {
        ...(typeof raw === 'object' ? raw : {}),

        id: raw?.id ?? slug,
        name,
        slug,

        description: normalizeText(
            raw?.description
        ),

        image:
            raw?.image ??
            raw?.imageUrl ??
            null,

        programCount: normalizeInteger(
            raw?.programCount ??
            raw?.program_count ??
            raw?.count
        ),

        sortOrder: normalizeInteger(
            raw?.sortOrder ??
            raw?.sort_order
        ) ?? 0,
    }
}

export async function getProgramCategories(
    options = {}
) {
    if (USE_MOCK_DATA) {
        const visible = getVisibleMockPrograms()

        const categories = programCategories
            .map(normalizeCategory)
            .filter(Boolean)
            .map((category) => ({
                ...category,

                programCount: visible.filter(
                    (program) =>
                        matchesCategory(
                            program,
                            category.slug
                        )
                ).length,
            }))

        return resolveMock(categories, options)
    }

    const response = await apiGet(
        ENDPOINTS.categories,
        getRequestOptions(options)
    )

    return extractCollection(
        response,
        ['categories']
    )
        .map(normalizeCategory)
        .filter(Boolean)
}

/* =========================================================
   PROGRAM DELIVERY FORMATS
   ========================================================= */

function normalizeFormatOption(raw) {
    const value = normalizeDeliveryFormat(raw)

    if (!value) {
        return null
    }

    const labels = {
        online: 'Online',
        in_person: 'In Person',
        hybrid: 'Hybrid',
    }

    const label = normalizeText(
        raw?.label ?? raw?.name
    ) || labels[value] || value

    return {
        ...(typeof raw === 'object' ? raw : {}),

        id: raw?.id ?? value,
        value,
        slug: value,
        label,
        name: label,
    }
}

export async function getProgramDeliveryFormats(
    options = {}
) {
    if (USE_MOCK_DATA) {
        return resolveMock(
            programDeliveryFormats
                .map(normalizeFormatOption)
                .filter(Boolean),
            options
        )
    }

    const response = await apiGet(
        ENDPOINTS.deliveryFormats,
        getRequestOptions(options)
    )

    return extractCollection(
        response,
        ['deliveryFormats', 'formats']
    )
        .map(normalizeFormatOption)
        .filter(Boolean)
}

/* =========================================================
   PROGRAM SEARCH AND FILTER SHORTCUTS
   ========================================================= */

export function searchPrograms(
    search,
    options = {}
) {
    return getPrograms({
        ...options,
        search,
    })
}

export function getProgramsByCategory(
    category,
    options = {}
) {
    return getPrograms({
        ...options,
        category,
    })
}

export function getProgramsByFormat(
    format,
    options = {}
) {
    return getPrograms({
        ...options,
        deliveryFormat: format,
    })
}

/* =========================================================
   RELATED PROGRAMS
   ========================================================= */

export async function getRelatedPrograms(
    slug,
    limit = programsConfig.relatedLimit,
    options = {}
) {
    const identifier = normalizeIdentifier(
        slug,
        'program slug'
    )

    const maximum = normalizePositiveInteger(
        limit,
        3,
        20
    )

    if (USE_MOCK_DATA) {
        const current = findMockProgramBySlug(
            identifier
        )

        const category = getDisplayName(
            current.category
        )

        const candidates = getVisibleMockPrograms()
            .filter(
                (program) =>
                    program.slug !== current.slug
            )
            .sort((a, b) => {
                const aCategory = Number(
                    Boolean(category) &&
                    matchesCategory(a, category)
                )

                const bCategory = Number(
                    Boolean(category) &&
                    matchesCategory(b, category)
                )

                return (
                    bCategory - aCategory ||
                    Number(b.isFeatured) -
                    Number(a.isFeatured)
                )
            })

        return resolveMock(
            candidates.slice(0, maximum),
            options
        )
    }

    const response = await apiGet(
        ENDPOINTS.related(identifier),
        {
            ...getRequestOptions(options),

            params: {
                limit: maximum,
            },
        }
    )

    return extractCollection(
        response,
        ['programs', 'relatedPrograms']
    )
        .map(normalizeProgram)
        .filter(
            (program) => program.slug !== identifier
        )
        .slice(0, maximum)
}

/* =========================================================
   AVAILABILITY RESPONSE NORMALIZATION
   ========================================================= */

function normalizeAvailability(payload) {
    const raw = payload?.availability ?? payload

    if (!raw || typeof raw !== 'object') {
        throw createError(
            'Program availability could not be verified.',
            502,
            'INVALID_AVAILABILITY_RESPONSE'
        )
    }

    const price = normalizePrice(
        raw.price ??
        raw.registrationFee ??
        raw.registration_fee
    )

    const remainingSlots = normalizeInteger(
        raw.remainingSlots ??
        raw.remaining_slots ??
        raw.availableSlots
    )

    const deadline = normalizeDate(
        raw.registrationDeadline ??
        raw.registration_deadline
    )

    const status = normalizeText(
        raw.status
    ).toLowerCase()

    const deadlineTimestamp =
        getDateTimestamp(deadline)

    const deadlinePassed =
        deadlineTimestamp !== null &&
        deadlineTimestamp <= Date.now()

    const explicitlyOpen = normalizeBoolean(
        raw.canRegister ??
        raw.registrationOpen ??
        raw.registration_open ??
        raw.isOpen
    )

    const canRegister =
        explicitlyOpen &&
        !deadlinePassed &&
        (
            remainingSlots === null ||
            remainingSlots > 0
        ) &&
        !CLOSED_REGISTRATION_STATUSES.includes(status) &&
        price !== null

    return {
        ...raw,

        programId:
            raw.programId ??
            raw.program_id ??
            null,

        slug: normalizeText(raw.slug),

        status,

        canRegister,
        registrationOpen: canRegister,
        isOpen: canRegister,

        capacity: normalizeInteger(raw.capacity),

        remainingSlots,

        registrationDeadline: deadline,

        price,
        registrationFee: price,

        currency: normalizeCurrency(raw.currency),

        minimumAge: normalizeInteger(
            raw.minimumAge ??
            raw.minimum_age
        ),

        guardianConsentRequired: normalizeBoolean(
            raw.guardianConsentRequired ??
            raw.guardian_consent_required
        ),

        reason: raw.reason ?? null,

        message: normalizeText(raw.message),

        isMock: false,
    }
}

/* =========================================================
   GET PROGRAM AVAILABILITY
   ========================================================= */

export async function getProgramAvailability(
    slug,
    options = {}
) {
    const identifier = normalizeIdentifier(
        slug,
        'program slug'
    )

    if (USE_MOCK_DATA) {
        const program = findMockProgramBySlug(
            identifier
        )

        return resolveMock(
            calculateMockAvailability(program),
            options
        )
    }

    const response = await apiGet(
        ENDPOINTS.availability(identifier),
        getRequestOptions(options)
    )

    return normalizeAvailability(response)
}

/* =========================================================
   REGISTRATION VALIDATION
   ========================================================= */

function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function normalizePhone(value) {
    return normalizeText(value)
        .replace(/[\s()-]/g, '')
}

function isValidPhone(value) {
    return /^\+?\d{7,15}$/.test(value)
}

function normalizeRegistrationPayload(payload = {}) {
    const firstName = normalizeText(
        payload.firstName ??
        payload.first_name
    )

    const lastName = normalizeText(
        payload.lastName ??
        payload.last_name
    )

    const email = normalizeText(
        payload.email
    ).toLowerCase()

    const phone = normalizePhone(payload.phone)

    const errors = {}

    if (!firstName || firstName.length > 80) {
        errors.firstName =
            'Enter a valid first name.'
    }

    if (!lastName || lastName.length > 80) {
        errors.lastName =
            'Enter a valid last name.'
    }

    if (
        !email ||
        email.length > 254 ||
        !isValidEmail(email)
    ) {
        errors.email =
            'Enter a valid email address.'
    }

    if (phone && !isValidPhone(phone)) {
        errors.phone =
            'Enter a valid phone number.'
    }

    if (payload.acceptedTerms !== true) {
        errors.acceptedTerms =
            'Terms and conditions must be accepted.'
    }

    if (payload.acceptedPrivacyPolicy !== true) {
        errors.acceptedPrivacyPolicy =
            'The privacy policy must be acknowledged.'
    }

    if (Object.keys(errors).length > 0) {
        throw createError(
            'Please review the registration details.',
            422,
            'REGISTRATION_VALIDATION_ERROR',
            errors
        )
    }

    return compactObject({
        firstName,
        lastName,
        email,
        phone,

        acceptedTerms: true,
        acceptedPrivacyPolicy: true,

        termsVersion: normalizeText(
            payload.termsVersion
        ),

        privacyPolicyVersion: normalizeText(
            payload.privacyPolicyVersion
        ),
    })
}

/* =========================================================
   REGISTRATION RESPONSE NORMALIZATION
   ========================================================= */

function normalizeRegistration(payload) {
    const raw = payload?.registration ?? payload

    if (!raw || typeof raw !== 'object') {
        throw createError(
            'Invalid registration response received.',
            502,
            'INVALID_REGISTRATION_RESPONSE'
        )
    }

    const id =
        raw.id ??
        raw.registrationId ??
        raw.registration_id ??
        raw.publicId ??
        raw.public_id ??
        null

    const reference = normalizeText(
        raw.reference ??
        raw.registrationNumber ??
        raw.registration_number ??
        raw.registrationReference ??
        id
    )

    if (!id && !reference) {
        throw createError(
            'The registration reference is missing.',
            502,
            'INVALID_REGISTRATION_RESPONSE'
        )
    }

    const program = raw.program
        ? normalizeProgram(raw.program)
        : null

    return {
        id: id ?? reference,
        reference,

        programId:
            raw.programId ??
            raw.program_id ??
            program?.id ??
            null,

        programSlug: normalizeText(
            raw.programSlug ??
            raw.program_slug ??
            program?.slug
        ),

        programTitle: normalizeText(
            raw.programTitle ??
            raw.program_title ??
            program?.title
        ),

        program,

        status: normalizeText(
            raw.status
        ).toLowerCase(),

        paymentStatus: normalizeText(
            raw.paymentStatus ??
            raw.payment_status ??
            raw.payment?.status
        ).toLowerCase(),

        paymentRequired: normalizeBoolean(
            raw.paymentRequired ??
            raw.payment_required ??
            raw.payment?.required
        ),

        amount: normalizePrice(
            raw.amount ??
            raw.totalAmount ??
            raw.total_amount ??
            raw.payment?.amount
        ),

        currency: normalizeCurrency(
            raw.currency ??
            raw.payment?.currency
        ),

        canCancel: normalizeBoolean(
            raw.canCancel ??
            raw.can_cancel
        ),

        cancellationDeadline: normalizeDate(
            raw.cancellationDeadline ??
            raw.cancellation_deadline
        ),

        cancellationReason: normalizeText(
            raw.cancellationReason ??
            raw.cancellation_reason
        ),

        eligibilityStatus: normalizeText(
            raw.eligibilityStatus ??
            raw.eligibility_status
        ),

        attendanceStatus: normalizeText(
            raw.attendanceStatus ??
            raw.attendance_status
        ),

        registeredAt: normalizeDate(
            raw.registeredAt ??
            raw.registered_at ??
            raw.createdAt ??
            raw.created_at
        ),

        confirmedAt: normalizeDate(
            raw.confirmedAt ??
            raw.confirmed_at
        ),

        cancelledAt: normalizeDate(
            raw.cancelledAt ??
            raw.cancelled_at
        ),

        completedAt: normalizeDate(
            raw.completedAt ??
            raw.completed_at
        ),

        updatedAt: normalizeDate(
            raw.updatedAt ??
            raw.updated_at
        ),
    }
}

/* =========================================================
   REGISTER FOR PROGRAM
   ========================================================= */

export async function registerForProgram(
    slug,
    payload,
    options = {}
) {
    const identifier = normalizeIdentifier(
        slug,
        'program slug'
    )

    const registrationData =
        normalizeRegistrationPayload(payload)

    checkCancellation(options.signal)

    if (USE_MOCK_DATA) {
        const program = findMockProgramBySlug(
            identifier
        )

        const availability =
            calculateMockAvailability(program)

        if (!availability.canRegister) {
            throw createError(
                'Registration for this program is unavailable.',
                409,
                availability.reason ??
                'REGISTRATION_CLOSED'
            )
        }

        throw createError(
            'Real registrations require a connected backend.',
            503,
            'MOCK_REGISTRATION_DISABLED'
        )
    }

    const response = await apiPost(
        ENDPOINTS.register(identifier),
        registrationData,
        getMutationOptions(options)
    )

    return normalizeRegistration(response)
}

/* =========================================================
   REGISTRATION HISTORY QUERY
   ========================================================= */

function normalizeRegistrationQuery(options = {}) {
    const allowedStatuses = [
        'pending',
        'pending_payment',
        'confirmed',
        'registered',
        'completed',
        'cancelled',
        'rejected',
        'failed',
        'waitlisted',
        'pending_eligibility',
    ]

    const status = normalizeText(
        options.status
    ).toLowerCase()

    return compactObject({
        page: normalizePositiveInteger(
            options.page,
            1
        ),

        limit: normalizePositiveInteger(
            options.limit ?? options.pageSize,
            DEFAULT_PAGE_SIZE,
            MAX_PAGE_SIZE
        ),

        status: allowedStatuses.includes(status)
            ? status
            : undefined,

        search: normalizeText(
            options.search
        ).slice(0, 200),

        sort: options.sort === 'oldest'
            ? 'oldest'
            : 'newest',
    })
}

/* =========================================================
   CUSTOMER PROGRAM REGISTRATIONS
   ========================================================= */

export async function getMyPrograms(options = {}) {
    const query = normalizeRegistrationQuery(
        options
    )

    if (USE_MOCK_DATA) {
        return resolveMock(
            {
                items: [],

                pagination: {
                    page: query.page,
                    currentPage: query.page,
                    limit: query.limit,
                    pageSize: query.limit,
                    total: 0,
                    totalItems: 0,
                    totalPages: 0,
                    itemCount: 0,
                    hasNextPage: false,
                    hasPreviousPage: query.page > 1,
                },

                isMock: true,
            },
            options
        )
    }

    const response = await apiGet(
        ENDPOINTS.myRegistrations,
        {
            ...getRequestOptions(options),
            params: query,
        }
    )

    const items = extractCollection(
        response,
        ['registrations', 'programs']
    ).map(normalizeRegistration)

    return {
        items,

        pagination: normalizePagination(
            response,
            query,
            items.length
        ),

        isMock: false,
    }
}

export function getMyProgramRegistrations(
    options = {}
) {
    return getMyPrograms(options)
}

/* =========================================================
   INDIVIDUAL REGISTRATION
   ========================================================= */

export async function getProgramRegistration(
    registrationId,
    options = {}
) {
    const identifier = normalizeIdentifier(
        registrationId,
        'registration ID'
    )

    requireServerMode()

    const response = await apiGet(
        ENDPOINTS.registration(identifier),
        getRequestOptions(options)
    )

    return normalizeRegistration(response)
}

/* =========================================================
   CANCEL REGISTRATION
   ========================================================= */

export async function cancelProgramRegistration(
    registrationId,
    payload = {},
    options = {}
) {
    const identifier = normalizeIdentifier(
        registrationId,
        'registration ID'
    )

    requireServerMode()

    const reason = normalizeText(payload.reason)

    if (reason.length > 500) {
        throw createError(
            'The cancellation reason must not exceed 500 characters.',
            422,
            'INVALID_CANCELLATION_REASON'
        )
    }

    const response = await apiPost(
        ENDPOINTS.cancelRegistration(identifier),
        compactObject({
            reason,
        }),
        getMutationOptions(options)
    )

    return normalizeRegistration(response)
}

/* =========================================================
   PAYMENT RESPONSE NORMALIZATION
   ========================================================= */

function normalizePayment(payload) {
    const raw = payload?.payment ?? payload

    if (!raw || typeof raw !== 'object') {
        throw createError(
            'Invalid payment response received.',
            502,
            'INVALID_PAYMENT_RESPONSE'
        )
    }

    const id =
        raw.id ??
        raw.paymentId ??
        raw.payment_id ??
        null

    const reference = normalizeText(
        raw.reference ??
        raw.paymentReference ??
        raw.payment_reference ??
        id
    )

    if (!id && !reference) {
        throw createError(
            'The payment reference is missing.',
            502,
            'INVALID_PAYMENT_RESPONSE'
        )
    }

    return {
        id: id ?? reference,
        reference,

        registrationId:
            raw.registrationId ??
            raw.registration_id ??
            null,

        provider: normalizeText(raw.provider),

        method: normalizeText(
            raw.method ??
            raw.paymentMethod
        ),

        status: normalizeText(
            raw.status
        ).toLowerCase(),

        amount: normalizePrice(raw.amount),

        currency: normalizeCurrency(raw.currency),

        receiptNumber: normalizeText(
            raw.receiptNumber ??
            raw.receipt_number
        ),

        message: normalizeText(raw.message),

        createdAt: normalizeDate(
            raw.createdAt ??
            raw.created_at
        ),

        paidAt: normalizeDate(
            raw.paidAt ??
            raw.paid_at
        ),

        updatedAt: normalizeDate(
            raw.updatedAt ??
            raw.updated_at
        ),
    }
}

/* =========================================================
   PROGRAM PAYMENT INITIATION
   ========================================================= */

export async function initiateProgramPayment(
    registrationId,
    payload = {},
    options = {}
) {
    const identifier = normalizeIdentifier(
        registrationId,
        'registration ID'
    )

    requireServerMode()

    const method = normalizeText(
        payload.method ??
        payload.paymentMethod
    ).toLowerCase()

    if (method !== 'mpesa') {
        throw createError(
            'The selected payment method is unsupported.',
            422,
            'UNSUPPORTED_PAYMENT_METHOD'
        )
    }

    const phone = normalizePhone(payload.phone)

    if (!phone || !isValidPhone(phone)) {
        throw createError(
            'Enter a valid payment phone number.',
            422,
            'INVALID_PAYMENT_PHONE'
        )
    }

    /*
     * The backend must determine the amount from
     * the registration record.
     *
     * Never trust a payment amount supplied by
     * the browser.
     */

    const response = await apiPost(
        ENDPOINTS.registrationPayment(identifier),
        {
            method,
            phone,
        },
        getMutationOptions(options)
    )

    return normalizePayment(response)
}

/* =========================================================
   PROGRAM PAYMENT STATUS
   ========================================================= */

export async function getProgramPaymentStatus(
    registrationId,
    options = {}
) {
    const identifier = normalizeIdentifier(
        registrationId,
        'registration ID'
    )

    requireServerMode()

    const response = await apiGet(
        ENDPOINTS.paymentStatus(identifier),
        getRequestOptions(options)
    )

    return normalizePayment(response)
}

/* =========================================================
   REGISTRATION STATUS HELPERS
   ========================================================= */

export function isProgramRegistrationConfirmed(
    registration
) {
    const status = normalizeText(
        registration?.status
    ).toLowerCase()

    const paymentStatus = normalizeText(
        registration?.paymentStatus
    ).toLowerCase()

    const confirmed = [
        'confirmed',
        'registered',
        'completed',
    ].includes(status)

    const paymentPending = [
        'pending',
        'unpaid',
        'required',
        'failed',
    ].includes(paymentStatus)

    if (!confirmed || paymentPending) {
        return false
    }

    if (registration?.paymentRequired) {
        return [
            'paid',
            'completed',
            'succeeded',
        ].includes(paymentStatus)
    }

    return true
}

export function canCancelProgramRegistration(
    registration
) {
    if (registration?.canCancel !== true) {
        return false
    }

    const status = normalizeText(
        registration.status
    ).toLowerCase()

    const terminalStatuses = [
        'cancelled',
        'completed',
        'rejected',
        'failed',
    ]

    if (terminalStatuses.includes(status)) {
        return false
    }

    const deadline = getDateTimestamp(
        registration.cancellationDeadline
    )

    return deadline === null ||
        deadline > Date.now()
}

/* =========================================================
   SERVICE STATUS
   ========================================================= */

export function getProgramsServiceStatus() {
    return {
        mode: USE_MOCK_DATA ? 'mock' : 'api',

        isMock: USE_MOCK_DATA,

        supportsProgramDiscovery: true,

        registrationApiEnabled: !USE_MOCK_DATA,

        registrationHistoryApiEnabled: !USE_MOCK_DATA,

        cancellationApiEnabled: !USE_MOCK_DATA,

        paymentApiEnabled: !USE_MOCK_DATA,

        backendConnectionVerified: false,
    }
}

/* =========================================================
   DEFAULT EXPORT
   ========================================================= */

const programsService = {
    getPrograms,
    getFeaturedPrograms,
    getUpcomingPrograms,
    getOpenPrograms,
    getFreePrograms,

    getProgramBySlug,
    getProgramById,

    getProgramCategories,
    getProgramDeliveryFormats,

    searchPrograms,
    getProgramsByCategory,
    getProgramsByFormat,
    getRelatedPrograms,

    getProgramAvailability,
    registerForProgram,

    getMyPrograms,
    getMyProgramRegistrations,
    getProgramRegistration,
    cancelProgramRegistration,

    initiateProgramPayment,
    getProgramPaymentStatus,

    isProgramRegistrationConfirmed,
    canCancelProgramRegistration,

    getProgramsServiceStatus,
}

export default programsService
