import {
    createHash,
} from 'node:crypto';

import {
    ApiError,
} from '../../utils/api-error.js';

import {
    supportConfig,
    contentConfig,
} from '../../config/env.js';

import * as supportRepository
    from './support.repository.js';

import * as supportValidation
    from './support.validation.js';

import * as supportService
    from './support.service.js';


/* =========================================================
   1. FAQ SERVICE CONSTANTS
========================================================= */

export const FAQ_SERVICE_OPERATIONS = Object.freeze({
    CATEGORIES:
        'getFAQCategories',

    QUESTIONS:
        'getFAQQuestions',
});


export const FAQ_SERVICE_LIMITS = Object.freeze({
    MAX_IDENTIFIER_LENGTH: 128,

    MAX_CATEGORY_LENGTH: 150,

    MAX_DATABASE_QUESTION_LENGTH: 500,

    MAX_PUBLIC_QUESTION_LENGTH: 300,

    MAX_ANSWER_LENGTH: 20000,

    MAX_DESCRIPTION_LENGTH: 1000,

    MAX_EXCERPT_LENGTH: 500,

    DEFAULT_EXCERPT_LENGTH: 250,

    MAX_ICON_LENGTH: 50,

    MAX_PAGE: 10000,

    MAX_PAGE_SIZE: 100,

    MAX_SEARCH_LENGTH: 500,
});


export const FAQ_SORT_OPTIONS = Object.freeze({
    DEFAULT:
        'default',

    RELEVANCE:
        'relevance',

    NEWEST:
        'newest',

    OLDEST:
        'oldest',

    TITLE_ASC:
        'title-asc',

    TITLE_DESC:
        'title-desc',
});


export const FAQ_SERVICE_ERROR_CODES = Object.freeze({
    SUPPORT_DISABLED:
        'SUPPORT_DISABLED',

    FAQ_DISABLED:
        'FAQ_SERVICE_DISABLED',

    CATEGORY_NOT_FOUND:
        'FAQ_CATEGORY_NOT_FOUND',

    QUESTION_NOT_FOUND:
        'FAQ_QUESTION_NOT_FOUND',

    INVALID_IDENTIFIER:
        'INVALID_FAQ_IDENTIFIER',

    INVALID_FILTERS:
        'INVALID_FAQ_FILTERS',

    INVALID_CATEGORY:
        'INVALID_FAQ_CATEGORY',

    INVALID_QUESTION:
        'INVALID_FAQ_QUESTION',

    INVALID_COLLECTION:
        'INVALID_FAQ_COLLECTION',

    INVALID_PAGINATION:
        'INVALID_FAQ_PAGINATION',

    INVALID_RESPONSE:
        'INVALID_FAQ_RESPONSE',

    CONTENT_UNAVAILABLE:
        'FAQ_CONTENT_UNAVAILABLE',

    CONTENT_NOT_PUBLISHED:
        'FAQ_CONTENT_NOT_PUBLISHED',

    INTEGRATION_UNAVAILABLE:
        'FAQ_INTEGRATION_UNAVAILABLE',
});


const FAQ_SORT_OPTION_SET = new Set(
    Object.values(
        FAQ_SORT_OPTIONS,
    ),
);


const FAQ_CATEGORY_IDENTIFIER_PATTERN =
    /^faq-[a-f0-9]{64}$/u;


const FAQ_QUESTION_IDENTIFIER_PATTERN =
    /^[1-9][0-9]{0,19}$/u;


const MAX_UNSIGNED_BIGINT =
    18446744073709551615n;


/* =========================================================
   2. FAQ SERVICE ERROR
========================================================= */

export class FAQServiceError extends ApiError {
    constructor(
        statusCode,

        message,

        code =
        FAQ_SERVICE_ERROR_CODES
            .INVALID_RESPONSE,

        details = null,
    ) {
        super(
            statusCode,

            message,

            {
                code,

                details,

                isOperational: true,

                expose: statusCode < 500,
            },
        );

        this.name = 'FAQServiceError';
    }
}


/* =========================================================
   3. ERROR FACTORIES
========================================================= */

function createFAQIntegrationError(
    integration,
) {
    return new FAQServiceError(
        503,

        `The ${integration} integration is unavailable.`,

        FAQ_SERVICE_ERROR_CODES
            .INTEGRATION_UNAVAILABLE,
    );
}


function createFAQCategoryNotFoundError() {
    return new FAQServiceError(
        404,

        'The FAQ category was not found.',

        FAQ_SERVICE_ERROR_CODES
            .CATEGORY_NOT_FOUND,
    );
}


function createFAQQuestionNotFoundError() {
    return new FAQServiceError(
        404,

        'The FAQ question was not found.',

        FAQ_SERVICE_ERROR_CODES
            .QUESTION_NOT_FOUND,
    );
}


function createInvalidFAQResponseError(
    message,

    code =
    FAQ_SERVICE_ERROR_CODES
        .INVALID_RESPONSE,
) {
    return new FAQServiceError(
        500,

        message,

        code,
    );
}


function createInvalidFAQFiltersError(
    message = 'The FAQ filters are invalid.',
) {
    return new FAQServiceError(
        422,

        message,

        FAQ_SERVICE_ERROR_CODES
            .INVALID_FILTERS,
    );
}


/* =========================================================
   4. GENERAL OBJECT HELPERS
========================================================= */

function isPlainObject(value) {
    if (
        value === null

        || typeof value !== 'object'

        || Array.isArray(value)
    ) {
        return false;
    }

    const prototype =
        Object.getPrototypeOf(value);

    return (
        prototype === Object.prototype

        || prototype === null
    );
}


function hasOwn(object, property) {
    return Object.prototype.hasOwnProperty.call(
        object,

        property,
    );
}


/* =========================================================
   5. INTEGRATION METHOD RESOLUTION
========================================================= */

function requireIntegrationMethod(
    integration,

    methodName,

    integrationName,
) {
    const method =
        integration[methodName];

    if (typeof method !== 'function') {
        throw createFAQIntegrationError(
            integrationName,
        );
    }

    return method;
}


function requireFAQRepositoryMethod(
    methodName,
) {
    return requireIntegrationMethod(
        supportRepository,

        methodName,

        'FAQ repository',
    );
}


function requireFAQValidationMethod(
    methodName,
) {
    return requireIntegrationMethod(
        supportValidation,

        methodName,

        'FAQ validation',
    );
}


/* =========================================================
   6. FEATURE GUARDS
========================================================= */

export function assertFAQServiceEnabled() {
    if (supportConfig.enabled !== true) {
        throw new FAQServiceError(
            503,

            'The support service is unavailable.',

            FAQ_SERVICE_ERROR_CODES
                .SUPPORT_DISABLED,
        );
    }

    if (supportConfig.faqEnabled !== true) {
        throw new FAQServiceError(
            503,

            'The FAQ service is unavailable.',

            FAQ_SERVICE_ERROR_CODES
                .FAQ_DISABLED,
        );
    }

    return supportService
        .assertFAQServiceEnabled();
}


/* =========================================================
   7. PUBLICATION FLAGS
========================================================= */

export function getFAQPublicationFlags() {
    return supportService
        .getSupportPublicationFlags();
}


/* =========================================================
   8. PUBLICATION ENFORCEMENT

   Raw FAQ records use is_published.

   Repository DTOs may instead contain
   published or status.

   Explicit unpublished records must never
   be converted into public records.
========================================================= */

export function isPublishedFAQRecord(
    value,
) {
    if (!isPlainObject(value)) {
        return false;
    }

    if (
        hasOwn(value, 'is_published')

        && ![
            true,
            1,
            '1',
            'true',
        ].includes(value.is_published)
    ) {
        return false;
    }

    return supportService
        .isPublicSupportContent(value);
}


/* =========================================================
   9. TEXT NORMALIZATION
========================================================= */

function normalizeFAQText(
    value,

    maximumLength,

    fallback = '',
) {
    return supportService.normalizeSupportText(
        value,

        maximumLength,

        fallback,
    );
}


/* =========================================================
   10. INTEGER NORMALIZATION
========================================================= */

function normalizeFAQInteger(
    value,

    fallback = null,
) {
    if (
        typeof value !== 'number'

        && typeof value !== 'string'
    ) {
        return fallback;
    }

    if (
        typeof value === 'string'

        && !/^-?[0-9]+$/u.test(value)
    ) {
        return fallback;
    }

    const normalized =
        Number(value);

    return Number.isSafeInteger(normalized)

        ? normalized

        : fallback;
}


function normalizeFAQCount(
    value,

    fallback = null,
) {
    const normalized =
        normalizeFAQInteger(
            value,

            fallback,
        );

    return (
        normalized !== null

        && normalized >= 0
    )

        ? normalized

        : fallback;
}


/* =========================================================
   11. FAQ QUESTION IDENTIFIERS

   Preserve BIGINT UNSIGNED values without
   unsafe JavaScript number conversion.
========================================================= */

export function normalizeFAQQuestionIdentifier(
    value,
) {
    let normalized;

    if (typeof value === 'string') {
        normalized =
            value.trim();
    } else if (
        typeof value === 'number'

        && Number.isSafeInteger(value)

        && value > 0
    ) {
        normalized =
            String(value);
    } else if (
        typeof value === 'bigint'

        && value > 0n
    ) {
        normalized =
            value.toString();
    } else {
        return null;
    }

    if (
        !FAQ_QUESTION_IDENTIFIER_PATTERN.test(
            normalized,
        )
    ) {
        return null;
    }

    if (
        BigInt(normalized)
        > MAX_UNSIGNED_BIGINT
    ) {
        return null;
    }

    return normalized;
}


export function requireFAQQuestionIdentifier(
    value,
) {
    const identifier =
        normalizeFAQQuestionIdentifier(
            value,
        );

    if (!identifier) {
        throw new FAQServiceError(
            422,

            'The FAQ question identifier is invalid.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    return identifier;
}


/* =========================================================
   12. FAQ CATEGORY TITLE NORMALIZATION
========================================================= */

export function normalizeFAQCategoryTitle(
    value,
) {
    return normalizeFAQText(
        value,

        FAQ_SERVICE_LIMITS
            .MAX_CATEGORY_LENGTH,
    );
}


/* =========================================================
   13. DETERMINISTIC CATEGORY IDENTIFIERS

   Existing repository identifiers take
   precedence.

   This helper provides deterministic
   identifiers when serializing raw rows.
========================================================= */

export function createFAQCategoryIdentifier(
    category,
) {
    const title =
        normalizeFAQCategoryTitle(
            category,
        );

    if (!title) {
        return null;
    }

    const normalized =
        title
            .normalize('NFKC')
            .trim()
            .replace(/\s+/gu, ' ')
            .toLowerCase();

    const digest =
        createHash('sha256')
            .update(normalized, 'utf8')
            .digest('hex');

    return `faq-${digest}`;
}


/* =========================================================
   14. CATEGORY IDENTIFIER VALIDATION
========================================================= */

export function normalizeFAQCategoryIdentifier(
    value,
) {
    if (typeof value !== 'string') {
        return null;
    }

    const normalized =
        value.trim();

    if (
        !FAQ_CATEGORY_IDENTIFIER_PATTERN.test(
            normalized,
        )
    ) {
        return null;
    }

    return normalized;
}


export function requireFAQCategoryIdentifier(
    value,
) {
    const identifier =
        normalizeFAQCategoryIdentifier(
            value,
        );

    if (!identifier) {
        throw new FAQServiceError(
            422,

            'The FAQ category identifier is invalid.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_IDENTIFIER,
        );
    }

    return identifier;
}


/* =========================================================
   15. RESOLVE CATEGORY IDENTIFIER

   Never replace a valid identifier already
   generated by the repository.
========================================================= */

function resolveFAQCategoryIdentifier(
    value,

    categoryTitle,
) {
    if (
        value !== undefined

        && value !== null
    ) {
        return normalizeFAQCategoryIdentifier(
            value,
        );
    }

    return createFAQCategoryIdentifier(
        categoryTitle,
    );
}


/* =========================================================
   16. FAQ CATEGORY DTO

   Categories are derived from published
   rows in the existing faqs table.
========================================================= */

export function serializeFAQCategory(
    value,
) {
    if (
        !isPublishedFAQRecord(value)
    ) {
        throw createFAQCategoryNotFoundError();
    }

    const title =
        normalizeFAQCategoryTitle(
            value.title

            ?? value.name

            ?? value.category,
        );

    const id =
        resolveFAQCategoryIdentifier(
            value.id

            ?? value.categoryId

            ?? value.category_id

            ?? value.slug,

            title,
        );

    const articleCount =
        normalizeFAQCount(
            value.articleCount

            ?? value.article_count

            ?? value.questionCount

            ?? value.question_count,
        );

    const sortOrder =
        normalizeFAQInteger(
            value.sortOrder

            ?? value.sort_order,

            0,
        );

    if (
        !id

        || !title

        || articleCount === null

        || articleCount < 1
    ) {
        throw createInvalidFAQResponseError(
            'A published FAQ category is invalid.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_CATEGORY,
        );
    }

    return {
        id,

        slug:
            id,

        title,

        name:
            title,

        description:
            '',

        icon:
            'help',

        articleCount,

        questionCount:
            articleCount,

        featured:
            false,

        sortOrder,

        createdAt:
            supportService.normalizeSupportDate(
                value.createdAt

                ?? value.created_at,
            ),

        updatedAt:
            supportService.normalizeSupportDate(
                value.updatedAt

                ?? value.updated_at,
            ),

        ...getFAQPublicationFlags(),
    };
}


/* =========================================================
   17. FAQ QUESTION EXCERPT
========================================================= */

function createFAQExcerpt(answer) {
    return answer
        .replace(/\s+/gu, ' ')
        .slice(
            0,

            FAQ_SERVICE_LIMITS
                .DEFAULT_EXCERPT_LENGTH,
        );
}


/* =========================================================
   18. FAQ QUESTION DTO

   Expose only verified database fields
   and explicitly derived frontend fields.

   No invented database columns.
========================================================= */

export function serializeFAQQuestion(
    value,
) {
    if (
        !isPublishedFAQRecord(value)
    ) {
        throw createFAQQuestionNotFoundError();
    }

    const id =
        normalizeFAQQuestionIdentifier(
            value.id,
        );

    const categoryTitle =
        normalizeFAQCategoryTitle(
            value.categoryTitle

            ?? value.category

            ?? value.categoryName,
        );

    const categoryId =
        resolveFAQCategoryIdentifier(
            value.categoryId

            ?? value.category_id,

            categoryTitle,
        );

    const question =
        normalizeFAQText(
            value.question

            ?? value.title,

            FAQ_SERVICE_LIMITS
                .MAX_PUBLIC_QUESTION_LENGTH,
        );

    const answer =
        normalizeFAQText(
            value.answer,

            FAQ_SERVICE_LIMITS
                .MAX_ANSWER_LENGTH,
        );

    if (
        !id

        || !categoryId

        || !categoryTitle

        || !question

        || !answer
    ) {
        throw createInvalidFAQResponseError(
            'A published FAQ question is invalid.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_QUESTION,
        );
    }

    return {
        id,

        slug:
            id,

        categoryId,

        categoryTitle,

        title:
            question,

        question,

        answer,

        paragraphs:
            [],

        excerpt:
            createFAQExcerpt(
                answer,
            ),

        keywords:
            [],

        tags:
            [],

        action:
            null,

        featured:
            false,

        popular:
            false,

        sortOrder:
            normalizeFAQInteger(
                value.sortOrder

                ?? value.sort_order,

                0,
            ),

        viewCount:
            0,

        createdAt:
            supportService.normalizeSupportDate(
                value.createdAt

                ?? value.created_at,
            ),

        updatedAt:
            supportService.normalizeSupportDate(
                value.updatedAt

                ?? value.updated_at,
            ),

        /*
         * The existing faqs table does not
         * contain a published_at column.
         */

        publishedAt:
            null,

        ...getFAQPublicationFlags(),
    };
}


/* =========================================================
   19. REPOSITORY COLLECTION EXTRACTION
========================================================= */

function extractFAQCollection(
    result,

    collectionKeys,
) {
    if (Array.isArray(result)) {
        return result;
    }

    if (!isPlainObject(result)) {
        throw createInvalidFAQResponseError(
            'The FAQ repository returned an invalid collection.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_COLLECTION,
        );
    }

    for (const key of collectionKeys) {
        if (Array.isArray(result[key])) {
            return result[key];
        }
    }

    throw createInvalidFAQResponseError(
        'The FAQ repository collection is unavailable.',

        FAQ_SERVICE_ERROR_CODES
            .INVALID_COLLECTION,
    );
}


/* =========================================================
   20. CATEGORY COLLECTION SERIALIZATION

   Repository grouping and ordering are
   authoritative.

   Duplicate identifiers indicate an
   inconsistent repository result.
========================================================= */

export function serializeFAQCategories(
    result,
) {
    const categories =
        extractFAQCollection(
            result,

            [
                'categories',

                'items',
            ],
        );

    const items = [];

    const identifiers =
        new Set();

    for (const category of categories) {
        const item =
            serializeFAQCategory(
                category,
            );

        if (
            identifiers.has(item.id)
        ) {
            throw createInvalidFAQResponseError(
                'Duplicate FAQ category identifiers were returned.',

                FAQ_SERVICE_ERROR_CODES
                    .INVALID_COLLECTION,
            );
        }

        identifiers.add(item.id);

        items.push(item);
    }

    return items;
}


/* =========================================================
   21. QUESTION COLLECTION SERIALIZATION

   Preserve SQL ordering and pagination.

   Do not re-sort a paginated collection.
========================================================= */

export function serializeFAQQuestions(
    result,
) {
    const questions =
        extractFAQCollection(
            result,

            [
                'items',

                'questions',

                'articles',
            ],
        );

    const items = [];

    const identifiers =
        new Set();

    for (const question of questions) {
        const item =
            serializeFAQQuestion(
                question,
            );

        if (
            identifiers.has(item.id)
        ) {
            throw createInvalidFAQResponseError(
                'Duplicate FAQ questions were returned.',

                FAQ_SERVICE_ERROR_CODES
                    .INVALID_COLLECTION,
            );
        }

        identifiers.add(item.id);

        items.push(item);
    }

    return items;
}


/* =========================================================
   22. FAQ PAGINATION CONFIGURATION
========================================================= */

function getFAQMaximumPageSize() {
    const configured =
        normalizeFAQCount(
            supportConfig.maxPageSize,
        );

    if (
        configured === null

        || configured < 1
    ) {
        throw createInvalidFAQResponseError(
            'The FAQ pagination configuration is invalid.',
        );
    }

    return Math.min(
        configured,

        FAQ_SERVICE_LIMITS
            .MAX_PAGE_SIZE,
    );
}


function getFAQDefaultPageSize() {
    const configured =
        normalizeFAQCount(
            supportConfig.defaultPageSize,
        );

    if (
        configured === null

        || configured < 1
    ) {
        throw createInvalidFAQResponseError(
            'The FAQ default page size is invalid.',
        );
    }

    return Math.min(
        configured,

        getFAQMaximumPageSize(),
    );
}


/* =========================================================
   23. FAQ SEARCH CONFIGURATION
========================================================= */

function getFAQMaximumSearchLength() {
    const configured =
        normalizeFAQCount(
            supportConfig.searchMaxLength,
        );

    if (
        configured === null

        || configured < 1
    ) {
        throw createInvalidFAQResponseError(
            'The FAQ search configuration is invalid.',
        );
    }

    return Math.min(
        configured,

        FAQ_SERVICE_LIMITS
            .MAX_SEARCH_LENGTH,
    );
}


/* =========================================================
   24. FAQ BOOLEAN FILTER NORMALIZATION
========================================================= */

function normalizeFAQBooleanFilter(
    value,

    field,
) {
    if (value === undefined) {
        return false;
    }

    if (
        value === true

        || value === false
    ) {
        return value;
    }

    throw createInvalidFAQFiltersError(
        `The ${field} filter must be a boolean.`,
    );
}


/* =========================================================
   25. FAQ FILTER NORMALIZATION

   HTTP inputs must already have passed
   endpoint-specific validation.

   This provides additional protection
   for internal service callers.
========================================================= */

export function normalizeFAQFilters(
    input = {},
) {
    if (!isPlainObject(input)) {
        throw createInvalidFAQFiltersError();
    }

    const allowedKeys =
        new Set([
            'page',

            'pageSize',

            'search',

            'query',

            'categoryId',

            'sort',

            'featured',

            'popular',

            /*
             * Computed repository input.
             * Never trust the supplied offset.
             */

            'offset',
        ]);

    for (
        const key
        of Reflect.ownKeys(input)
    ) {
        if (
            typeof key !== 'string'

            || !allowedKeys.has(key)
        ) {
            throw createInvalidFAQFiltersError(
                'Unsupported FAQ filters were supplied.',
            );
        }
    }

    const page =
        input.page === undefined

            ? 1

            : normalizeFAQCount(
                input.page,
            );

    const pageSize =
        input.pageSize === undefined

            ? getFAQDefaultPageSize()

            : normalizeFAQCount(
                input.pageSize,
            );

    if (
        page === null

        || page < 1

        || page >
        FAQ_SERVICE_LIMITS.MAX_PAGE
    ) {
        throw createInvalidFAQFiltersError(
            'The FAQ page number is invalid.',
        );
    }

    if (
        pageSize === null

        || pageSize < 1

        || pageSize >
        getFAQMaximumPageSize()
    ) {
        throw createInvalidFAQFiltersError(
            'The FAQ page size is invalid.',
        );
    }

    if (
        input.search !== undefined

        && input.query !== undefined

        && input.search !== input.query
    ) {
        throw createInvalidFAQFiltersError(
            'Conflicting FAQ search values were supplied.',
        );
    }

    const rawSearch =
        input.search

        ?? input.query

        ?? '';

    if (typeof rawSearch !== 'string') {
        throw createInvalidFAQFiltersError(
            'The FAQ search value is invalid.',
        );
    }

    if (
        rawSearch.length >
        getFAQMaximumSearchLength()

        || /[\u0000-\u001f\u007f]/u.test(
            rawSearch,
        )
    ) {
        throw createInvalidFAQFiltersError(
            'The FAQ search value is invalid.',
        );
    }

    const search =
        rawSearch.trim();

    let categoryId = null;

    if (
        input.categoryId !== undefined

        && input.categoryId !== null

        && input.categoryId !== ''
    ) {
        categoryId =
            requireFAQCategoryIdentifier(
                input.categoryId,
            );
    }

    const sort =
        input.sort

        ?? (
            search

                ? FAQ_SORT_OPTIONS.RELEVANCE

                : FAQ_SORT_OPTIONS.DEFAULT
        );

    if (
        !FAQ_SORT_OPTION_SET.has(sort)
    ) {
        throw createInvalidFAQFiltersError(
            'The FAQ sorting option is invalid.',
        );
    }

    const featured =
        normalizeFAQBooleanFilter(
            input.featured,

            'featured',
        );

    const popular =
        normalizeFAQBooleanFilter(
            input.popular,

            'popular',
        );

    const offset =
        (page - 1) * pageSize;

    return Object.freeze({
        page,

        pageSize,

        search,

        categoryId,

        sort,

        featured,

        popular,

        offset,
    });
}


/* =========================================================
   26. REPOSITORY INPUT ADAPTER

   Do not pass arbitrary service options
   or client-supplied offsets to SQL.
========================================================= */

function toFAQRepositoryFilters(
    filters,
) {
    return {
        page:
            filters.page,

        pageSize:
            filters.pageSize,

        search:
            filters.search,

        sort:
            filters.sort,

        featured:
            filters.featured,

        popular:
            filters.popular,

        ...(
            filters.categoryId

                ? {
                    categoryId:
                        filters.categoryId,
                }

                : {}
        ),
    };
}


/* =========================================================
   27. FAQ FILTER RESPONSE DTO
========================================================= */

export function serializeFAQFilters(
    filters,
) {
    return {
        page:
            filters.page,

        pageSize:
            filters.pageSize,

        categoryId:
            filters.categoryId,

        search:
            filters.search,

        query:
            filters.search,

        sort:
            filters.sort,

        featured:
            filters.featured,

        popular:
            filters.popular,
    };
}


/* =========================================================
   28. EMPTY FAQ PAGINATION

   Used when a supported filter cannot
   match the existing faqs schema.
========================================================= */

export function createEmptyFAQPagination(
    filters,
) {
    return {
        page:
            filters.page,

        pageSize:
            filters.pageSize,

        totalItems:
            0,

        totalPages:
            0,

        hasPreviousPage:
            filters.page > 1,

        hasNextPage:
            false,
    };
}


/* =========================================================
   29. FAQ PAGINATION SERIALIZATION
========================================================= */

export function serializeFAQPagination(
    pagination,

    filters,

    itemCount,
) {
    if (!isPlainObject(pagination)) {
        throw createInvalidFAQResponseError(
            'FAQ pagination information is unavailable.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    const page =
        normalizeFAQCount(
            pagination.page,
        );

    const pageSize =
        normalizeFAQCount(
            pagination.pageSize,
        );

    const totalItems =
        normalizeFAQCount(
            pagination.totalItems

            ?? pagination.total,
        );

    if (
        page !== filters.page

        || pageSize !== filters.pageSize

        || totalItems === null

        || !Number.isSafeInteger(itemCount)

        || itemCount < 0

        || itemCount > pageSize

        || itemCount > totalItems
    ) {
        throw createInvalidFAQResponseError(
            'The FAQ pagination information is inconsistent.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    const totalPages =
        Math.ceil(
            totalItems / pageSize,
        );

    const remainingItems =
        Math.max(
            0,

            totalItems - filters.offset,
        );

    if (
        itemCount >
        Math.min(
            pageSize,

            remainingItems,
        )
    ) {
        throw createInvalidFAQResponseError(
            'The FAQ page contains an inconsistent number of questions.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_PAGINATION,
        );
    }

    return {
        page,

        pageSize,

        totalItems,

        totalPages,

        hasPreviousPage:
            page > 1,

        hasNextPage:
            page < totalPages,
    };
}


/* =========================================================
   30. SAFE FAQ RESPONSE SERIALIZATION

   Reuse the existing bounded JSON
   serializer from support.service.js.
========================================================= */

export function serializeFAQResponse(
    value,
) {
    return supportService
        .serializeSupportResponse(
            value,
        );
}


/* =========================================================
   31. EMPTY FAQ QUESTIONS RESPONSE
========================================================= */

export function createEmptyFAQQuestionsResponse(
    filters,
) {
    return serializeFAQResponse({
        questions:
            [],

        pagination:
            createEmptyFAQPagination(
                filters,
            ),

        filters:
            serializeFAQFilters(
                filters,
            ),

        query:
            filters.search,

        ...getFAQPublicationFlags(),
    });
}


/* =========================================================
   32. FAQ QUESTION PAGE SERIALIZATION
========================================================= */

export function serializeFAQQuestionPage(
    result,

    filters,
) {
    if (!isPlainObject(result)) {
        throw createInvalidFAQResponseError(
            'The FAQ repository returned an invalid page.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_COLLECTION,
        );
    }

    const questions =
        serializeFAQQuestions(
            result,
        );

    if (filters.categoryId) {
        for (const question of questions) {
            if (
                question.categoryId
                !== filters.categoryId
            ) {
                throw createInvalidFAQResponseError(
                    'The FAQ category filter was not respected.',

                    FAQ_SERVICE_ERROR_CODES
                        .INVALID_COLLECTION,
                );
            }
        }
    }

    const pagination =
        serializeFAQPagination(
            result.pagination,

            filters,

            questions.length,
        );

    return serializeFAQResponse({
        questions,

        pagination,

        filters:
            serializeFAQFilters(
                filters,
            ),

        query:
            filters.search,

        ...getFAQPublicationFlags(),
    });
}


/* =========================================================
   33. GET PUBLISHED FAQ CATEGORIES
========================================================= */

export async function getFAQCategories() {
    assertFAQServiceEnabled();

    const listFAQCategories =
        requireFAQRepositoryMethod(
            'listFAQCategories',
        );

    const result =
        await listFAQCategories();

    const categories =
        serializeFAQCategories(
            result,
        );

    return serializeFAQResponse({
        categories,

        ...getFAQPublicationFlags(),
    });
}


/* =========================================================
   34. GET PUBLISHED FAQ CATEGORY

   Internal service operation.

   No additional public route is required.
========================================================= */

export async function getFAQCategory(
    identifier,
) {
    assertFAQServiceEnabled();

    const categoryId =
        requireFAQCategoryIdentifier(
            identifier,
        );

    const findFAQCategory =
        requireFAQRepositoryMethod(
            'findFAQCategory',
        );

    const result =
        await findFAQCategory(
            categoryId,
        );

    if (!result) {
        throw createFAQCategoryNotFoundError();
    }

    const category =
        serializeFAQCategory(
            result,
        );

    if (category.id !== categoryId) {
        throw createInvalidFAQResponseError(
            'The repository returned an unexpected FAQ category.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_CATEGORY,
        );
    }

    return serializeFAQResponse({
        category,

        ...getFAQPublicationFlags(),
    });
}


/* =========================================================
   35. REQUIRE PUBLIC FAQ CATEGORY
========================================================= */

export async function requirePublicFAQCategory(
    identifier,
) {
    const response =
        await getFAQCategory(
            identifier,
        );

    return response.category;
}


/* =========================================================
   36. GET PUBLISHED FAQ QUESTIONS

   The existing faqs table does not contain
   featured or popular flags.

   Such filters therefore return an empty
   collection rather than invented matches.
========================================================= */

export async function getFAQQuestions(
    input = {},
) {
    assertFAQServiceEnabled();

    const filters =
        normalizeFAQFilters(
            input,
        );

    if (
        filters.featured

        || filters.popular
    ) {
        return createEmptyFAQQuestionsResponse(
            filters,
        );
    }

    const repositoryMethod =
        filters.search

            ? 'searchFAQQuestions'

            : 'listFAQQuestions';

    const loadQuestions =
        requireFAQRepositoryMethod(
            repositoryMethod,
        );

    const result =
        await loadQuestions(
            toFAQRepositoryFilters(
                filters,
            ),
        );

    return serializeFAQQuestionPage(
        result,

        filters,
    );
}


/* =========================================================
   37. GET FAQ QUESTIONS BY CATEGORY
========================================================= */

export async function getFAQQuestionsByCategory(
    identifier,

    input = {},
) {
    assertFAQServiceEnabled();

    const category =
        await requirePublicFAQCategory(
            identifier,
        );

    const filters =
        normalizeFAQFilters(
            input,
        );

    if (
        filters.categoryId

        && filters.categoryId !== category.id
    ) {
        throw createInvalidFAQFiltersError(
            'Conflicting FAQ category filters were supplied.',
        );
    }

    const response =
        await getFAQQuestions({
            ...toFAQRepositoryFilters(
                filters,
            ),

            categoryId:
                category.id,
        });

    return serializeFAQResponse({
        ...response,

        category,
    });
}


/* =========================================================
   38. GET INDIVIDUAL FAQ QUESTION

   Internal service operation.

   Do not expose unpublished records.
========================================================= */

export async function getFAQQuestion(
    identifier,
) {
    assertFAQServiceEnabled();

    const id =
        requireFAQQuestionIdentifier(
            identifier,
        );

    const findFAQById =
        requireFAQRepositoryMethod(
            'findFAQById',
        );

    const result =
        await findFAQById(id);

    if (!result) {
        throw createFAQQuestionNotFoundError();
    }

    const question =
        serializeFAQQuestion(
            result,
        );

    if (question.id !== id) {
        throw createInvalidFAQResponseError(
            'The repository returned an unexpected FAQ question.',

            FAQ_SERVICE_ERROR_CODES
                .INVALID_QUESTION,
        );
    }

    return serializeFAQResponse({
        question,

        ...getFAQPublicationFlags(),
    });
}


/* =========================================================
   39. REQUIRE PUBLIC FAQ QUESTION
========================================================= */

export async function requirePublicFAQQuestion(
    identifier,
) {
    const response =
        await getFAQQuestion(
            identifier,
        );

    return response.question;
}


/* =========================================================
   40. SEARCH FAQ QUESTIONS

   Search execution remains inside the
   parameterized repository queries.
========================================================= */

export async function searchFAQQuestions(
    input = {},
) {
    assertFAQServiceEnabled();

    if (!isPlainObject(input)) {
        throw createInvalidFAQFiltersError();
    }

    const filters =
        normalizeFAQFilters({
            ...input,

            sort:
                input.sort

                ?? FAQ_SORT_OPTIONS.RELEVANCE,
        });

    if (!filters.search) {
        throw createInvalidFAQFiltersError(
            'A FAQ search value is required.',
        );
    }

    return getFAQQuestions(
        toFAQRepositoryFilters(
            filters,
        ),
    );
}


/* =========================================================
   41. PUBLISHED FAQ CONTENT INTEGRATION

   Use the central Content service through
   the shared Support service.

   Do not query website_pages directly.
========================================================= */

export async function getPublishedFAQContent(
    options = {},
) {
    assertFAQServiceEnabled();

    if (contentConfig.enabled !== true) {
        throw new FAQServiceError(
            503,

            'Published FAQ page content is unavailable.',

            FAQ_SERVICE_ERROR_CODES
                .CONTENT_UNAVAILABLE,
        );
    }

    const serviceOptions =
        supportService
            .normalizeSupportServiceOptions(
                options,
            );

    const document =
        await supportService.getPublishedFAQPage(
            serviceOptions,
        );

    if (
        !supportService.isPublicSupportContent(
            document,

            {
                requirePublication:
                    true,
            },
        )

        || document.pageKey !== 'faq'

        || !isPlainObject(document.content)

        || !supportService.isPublicSupportContent(
            document.content,
        )
    ) {
        throw new FAQServiceError(
            404,

            'Published FAQ page content was not found.',

            FAQ_SERVICE_ERROR_CODES
                .CONTENT_NOT_PUBLISHED,
        );
    }

    return document;
}


/* =========================================================
   42. PUBLISHED FAQ SECTION EXTRACTION

   Page content controls presentation.

   FAQ categories and questions remain
   authoritative database collections.
========================================================= */

function extractPublishedFAQSection(
    document,

    sectionKey,
) {
    if (
        hasOwn(
            document.content,

            sectionKey,
        )
    ) {
        const section =
            document.content[sectionKey];

        if (
            !supportService
                .isPublicSupportContent(
                    section,
                )
        ) {
            return null;
        }

        return section;
    }

    if (!Array.isArray(document.sections)) {
        return null;
    }

    const section =
        document.sections.find(
            (item) =>
                item?.key === sectionKey,
        );

    if (
        !section

        || !supportService
            .isPublicSupportContent(
                section,
            )

        || !supportService
            .isPublicSupportContent(
                section.content,
            )
    ) {
        return null;
    }

    return section.content;
}


/* =========================================================
   43. FAQ HERO SERIALIZATION

   Explicit presentation field allowlist.
========================================================= */

export function serializeFAQHero(
    value,
) {
    if (
        !supportService
            .isPublicSupportContent(value)
    ) {
        return null;
    }

    const title =
        normalizeFAQText(
            value.title,

            300,
        );

    if (!title) {
        return null;
    }

    return {
        id:
            'faq-hero',

        enabled:
            true,

        visible:
            true,

        sortOrder:
            normalizeFAQInteger(
                value.sortOrder,

                10,
            ),

        eyebrow:
            normalizeFAQText(
                value.eyebrow,

                100,
            ),

        title,

        description:
            normalizeFAQText(
                value.description,

                2000,
            ),

        searchPlaceholder:
            normalizeFAQText(
                value.searchPlaceholder,

                200,
            ),
    };
}


/* =========================================================
   44. FAQ SUPPORT SECTION SERIALIZATION
========================================================= */

export function serializeFAQSupportSection(
    value,
) {
    if (
        !supportService
            .isPublicSupportContent(value)
    ) {
        return null;
    }

    const title =
        normalizeFAQText(
            value.title,

            300,
        );

    if (!title) {
        return null;
    }

    return {
        id:
            'faq-support',

        enabled:
            true,

        visible:
            true,

        sortOrder:
            normalizeFAQInteger(
                value.sortOrder,

                30,
            ),

        title,

        description:
            normalizeFAQText(
                value.description,

                2000,
            ),

        primaryAction:
            supportService
                .serializeSupportAction(
                    value.primaryAction,
                ),

        secondaryAction:
            supportService
                .serializeSupportAction(
                    value.secondaryAction,
                ),
    };
}


/* =========================================================
   45. FAQ PAGE PRESENTATION DTO

   Never expose embedded editorial FAQ
   collections as authoritative records.
========================================================= */

export function serializeFAQPagePresentation(
    document,
) {
    if (
        !isPlainObject(document)

        || document.pageKey !== 'faq'

        || !supportService
            .isPublicSupportContent(
                document,

                {
                    requirePublication:
                        true,
                },
            )

        || !isPlainObject(document.content)
    ) {
        throw createInvalidFAQResponseError(
            'The published FAQ page document is invalid.',
        );
    }

    const hero =
        serializeFAQHero(
            extractPublishedFAQSection(
                document,

                'hero',
            ),
        );

    const support =
        serializeFAQSupportSection(
            extractPublishedFAQSection(
                document,

                'support',
            ),
        );

    return {
        pageKey:
            'faq',

        hero,

        support,

        updatedAt:
            supportService.normalizeSupportDate(
                document.updatedAt,
            ),

        publishedAt:
            supportService.normalizeSupportDate(
                document.publishedAt,
            ),

        ...getFAQPublicationFlags(),
    };
}


/* =========================================================
   46. GET FAQ PAGE PRESENTATION

   Internal convenience operation.

   The existing Content endpoint remains
   responsible for the public FAQ page.
========================================================= */

export async function getFAQPagePresentation(
    options = {},
) {
    const document =
        await getPublishedFAQContent(
            options,
        );

    return serializeFAQResponse(
        serializeFAQPagePresentation(
            document,
        ),
    );
}


/* =========================================================
   47. COMBINED FAQ PAGE DATA

   Optional internal orchestration helper.

   No additional public endpoint is
   introduced by this implementation.
========================================================= */

export async function getFAQData(
    input = {},

    options = {},
) {
    assertFAQServiceEnabled();

    const filters =
        normalizeFAQFilters(
            input,
        );

    const [
        categoryResponse,

        questionResponse,

        presentation,
    ] = await Promise.all([
        getFAQCategories(),

        getFAQQuestions(
            toFAQRepositoryFilters(
                filters,
            ),
        ),

        getFAQPagePresentation(
            options,
        ),
    ]);

    const categoryIds =
        new Set(
            categoryResponse.categories.map(
                (category) =>
                    category.id,
            ),
        );

    for (
        const question
        of questionResponse.questions
    ) {
        if (
            !categoryIds.has(
                question.categoryId,
            )
        ) {
            throw createInvalidFAQResponseError(
                'A FAQ question references an unavailable category.',

                FAQ_SERVICE_ERROR_CODES
                    .INVALID_COLLECTION,
            );
        }
    }

    return serializeFAQResponse({
        ...presentation,

        categories:
            categoryResponse.categories,

        questions:
            questionResponse.questions,

        pagination:
            questionResponse.pagination,

        filters:
            questionResponse.filters,

        query:
            questionResponse.query,

        ...getFAQPublicationFlags(),
    });
}


/* =========================================================
   48. TRUSTED FAQ REQUEST INTEGRATION

   The validation module owns the trusted
   request envelope.

   Never consume req.query or req.params
   directly inside the FAQ service.
========================================================= */

const FAQ_VALIDATION_ADAPTERS =
    Object.freeze({
        CATEGORIES:
            'toFAQCategoriesRepositoryInput',

        QUESTIONS:
            'toFAQQuestionsRepositoryInput',
    });


function requireFAQRequestAdapter(
    methodName,
) {
    return requireFAQValidationMethod(
        methodName,
    );
}


/* =========================================================
   49. FAQ CATEGORIES REQUEST ADAPTER
========================================================= */

export async function getFAQCategoriesFromRequest(
    req,
) {
    const toRepositoryInput =
        requireFAQRequestAdapter(
            FAQ_VALIDATION_ADAPTERS
                .CATEGORIES,
        );

    /*
     * This adapter must verify the trusted
     * FAQ categories validation operation.
     */

    toRepositoryInput(req);

    return getFAQCategories();
}


/* =========================================================
   50. FAQ QUESTIONS REQUEST ADAPTER
========================================================= */

export async function getFAQQuestionsFromRequest(
    req,
) {
    const toRepositoryInput =
        requireFAQRequestAdapter(
            FAQ_VALIDATION_ADAPTERS
                .QUESTIONS,
        );

    /*
     * This adapter must verify the trusted
     * FAQ questions validation operation
     * before returning repository filters.
     */

    const input =
        toRepositoryInput(req);

    return getFAQQuestions(
        input,
    );
}


/* =========================================================
   51. REQUEST ADAPTER REGISTRY
========================================================= */

export const FAQ_SERVICE_REQUEST_ADAPTERS =
    Object.freeze({
        [FAQ_SERVICE_OPERATIONS.CATEGORIES]:
            getFAQCategoriesFromRequest,

        [FAQ_SERVICE_OPERATIONS.QUESTIONS]:
            getFAQQuestionsFromRequest,
    });


export function getFAQServiceRequestAdapter(
    operation,
) {
    if (
        typeof operation !== 'string'

        || !hasOwn(
            FAQ_SERVICE_REQUEST_ADAPTERS,

            operation,
        )
    ) {
        throw createFAQIntegrationError(
            'FAQ request adapter',
        );
    }

    return FAQ_SERVICE_REQUEST_ADAPTERS[
        operation
    ];
}


/* =========================================================
   52. REQUIRED REPOSITORY METHODS
========================================================= */

const REQUIRED_FAQ_REPOSITORY_METHODS =
    Object.freeze([
        'listFAQCategories',

        'findFAQCategory',

        'listFAQQuestions',

        'findFAQById',

        'searchFAQQuestions',
    ]);


/* =========================================================
   53. REQUIRED VALIDATION METHODS
========================================================= */

const REQUIRED_FAQ_VALIDATION_METHODS =
    Object.freeze([
        'requireValidatedSupportRequest',

        FAQ_VALIDATION_ADAPTERS.CATEGORIES,

        FAQ_VALIDATION_ADAPTERS.QUESTIONS,
    ]);


/* =========================================================
   54. REQUIRED SUPPORT SERVICE METHODS
========================================================= */

const REQUIRED_SUPPORT_SERVICE_METHODS =
    Object.freeze([
        'assertFAQServiceEnabled',

        'getSupportPublicationFlags',

        'isPublicSupportContent',

        'normalizeSupportText',

        'normalizeSupportDate',

        'serializeSupportResponse',

        'serializeSupportAction',

        'normalizeSupportServiceOptions',

        'getPublishedFAQPage',
    ]);


/* =========================================================
   55. INTEGRATION INSPECTION
========================================================= */

function inspectIntegration(
    integration,

    requiredMethods,
) {
    const available = [];

    const missing = [];

    for (
        const method
        of requiredMethods
    ) {
        if (
            typeof integration[method]
            === 'function'
        ) {
            available.push(method);
        } else {
            missing.push(method);
        }
    }

    return {
        compatible:
            missing.length === 0,

        available,

        missing,
    };
}


/* =========================================================
   56. FAQ INTEGRATION STATUS

   Static export inspection only.

   No database queries or runtime tests.
========================================================= */

export function getFAQIntegrationStatus() {
    const repository =
        inspectIntegration(
            supportRepository,

            REQUIRED_FAQ_REPOSITORY_METHODS,
        );

    const validation =
        inspectIntegration(
            supportValidation,

            REQUIRED_FAQ_VALIDATION_METHODS,
        );

    const support =
        inspectIntegration(
            supportService,

            REQUIRED_SUPPORT_SERVICE_METHODS,
        );

    return {
        compatible:
            repository.compatible

            && validation.compatible

            && support.compatible,

        repository,

        validation,

        support,

        runtimeVerified:
            false,
    };
}


/* =========================================================
   57. FAQ COMPATIBILITY ASSERTION

   Intended for future route registration.

   Not executed automatically.
========================================================= */

export function assertFAQServiceCompatibility() {
    const status =
        getFAQIntegrationStatus();

    if (!status.compatible) {
        throw createFAQIntegrationError(
            'FAQ service',
        );
    }

    return true;
}


/* =========================================================
   58. FAQ SERVICE CONFIGURATION

   Internal diagnostics only.
========================================================= */

export function getFAQServiceConfiguration() {
    return {
        enabled:
            supportConfig.enabled === true

            && supportConfig.faqEnabled === true,

        database: {
            table:
                'faqs',

            separateCategoryTable:
                false,

            publishedRecordsOnly:
                true,

            categoryGrouping:
                'repository',

            categoryIdentifiers:
                'deterministic-sha256',

            questionIdentifiers:
                'unsigned-bigint-string',
        },

        features: {
            categoryListing:
                true,

            categoryLookup:
                true,

            questionListing:
                true,

            questionLookup:
                true,

            search:
                true,

            filtering:
                true,

            pagination:
                true,

            featuredFilter:
                'empty-collection',

            popularFilter:
                'empty-collection',

            keywords:
                false,

            actions:
                false,

            viewTracking:
                false,
        },

        pagination: {
            defaultPageSize:
                getFAQDefaultPageSize(),

            maximumPageSize:
                getFAQMaximumPageSize(),

            maximumPage:
                FAQ_SERVICE_LIMITS.MAX_PAGE,
        },

        search: {
            maximumLength:
                getFAQMaximumSearchLength(),

            execution:
                'repository',

            sorting:
                Object.values(
                    FAQ_SORT_OPTIONS,
                ),
        },

        content: {
            enabled:
                contentConfig.enabled === true,

            pageKey:
                'faq',

            publishedOnly:
                true,

            databaseQuestionsAuthoritative:
                true,

            frontendMockFallback:
                false,
        },

        integration:
            getFAQIntegrationStatus(),

        runtimeVerified:
            false,
    };
}


/* =========================================================
   59. DEFAULT FAQ SERVICE EXPORT
========================================================= */

const faqService = Object.freeze({
    FAQ_SERVICE_OPERATIONS,

    FAQ_SERVICE_LIMITS,

    FAQ_SORT_OPTIONS,

    FAQ_SERVICE_ERROR_CODES,

    FAQ_SERVICE_REQUEST_ADAPTERS,

    FAQServiceError,

    assertFAQServiceEnabled,

    getFAQPublicationFlags,

    isPublishedFAQRecord,

    normalizeFAQQuestionIdentifier,

    requireFAQQuestionIdentifier,

    normalizeFAQCategoryTitle,

    createFAQCategoryIdentifier,

    normalizeFAQCategoryIdentifier,

    requireFAQCategoryIdentifier,

    serializeFAQCategory,

    serializeFAQQuestion,

    serializeFAQCategories,

    serializeFAQQuestions,

    normalizeFAQFilters,

    serializeFAQFilters,

    createEmptyFAQPagination,

    serializeFAQPagination,

    serializeFAQResponse,

    createEmptyFAQQuestionsResponse,

    serializeFAQQuestionPage,

    getFAQCategories,

    getFAQCategory,

    requirePublicFAQCategory,

    getFAQQuestions,

    getFAQQuestionsByCategory,

    getFAQQuestion,

    requirePublicFAQQuestion,

    searchFAQQuestions,

    getPublishedFAQContent,

    serializeFAQHero,

    serializeFAQSupportSection,

    serializeFAQPagePresentation,

    getFAQPagePresentation,

    getFAQData,

    getFAQCategoriesFromRequest,

    getFAQQuestionsFromRequest,

    getFAQServiceRequestAdapter,

    getFAQIntegrationStatus,

    assertFAQServiceCompatibility,

    getFAQServiceConfiguration,
});


export default faqService;
