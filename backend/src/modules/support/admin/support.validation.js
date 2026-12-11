import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

import {
    normalizeSupportArticleAction,
} from '../support.repository.js';

const identifier = z.string()
    .refine(
        (value) => (
            /^[1-9]\d{0,19}$/.test(value)
            && BigInt(value) <= 18446744073709551615n
        ),
        'Invalid identifier.',
    );

const slug = z.string()
    .trim()
    .min(1)
    .max(128)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const text = (max) => z.string().trim().min(1).max(max);

const nullableText = (max) => text(max).nullable();

const sortOrder = z.number()
    .int()
    .min(-2147483648)
    .max(2147483647);

const messageStatus = z.enum([
    'new',
    'read',
    'resolved',
]);

const articleStatus = z.enum([
    'draft',
    'published',
    'archived',
]);

const booleanQuery = z.enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional();

function integerQuery(min, max, fallback) {
    return z.string()
        .regex(/^\d+$/)
        .transform(Number)
        .refine(
            (value) => (
                Number.isSafeInteger(value)
                && value >= min
                && value <= max
            ),
        )
        .optional()
        .transform((value) => value ?? fallback);
}

const pagination = {
    page: integerQuery(1, 100000, 1),
    limit: integerQuery(1, 100, 25),

    search: z.string()
        .trim()
        .max(200)
        .optional(),

    sort: z.enum([
        'newest',
        'oldest',
    ]).optional().transform(
        (value) => value ?? 'newest',
    ),
};

const messageList = z.object({
    ...pagination,

    status: messageStatus.optional(),
    category: text(150).optional(),
    customerId: identifier.optional(),
}).strict();

const faqList = z.object({
    ...pagination,

    category: text(150).optional(),
    isPublished: booleanQuery,
}).strict();

const categoryList = z.object({
    ...pagination,

    isActive: booleanQuery,
    isFeatured: booleanQuery,
}).strict();

const articleList = z.object({
    ...pagination,

    categoryId: identifier.optional(),
    status: articleStatus.optional(),
    isFeatured: booleanQuery,
    isPopular: booleanQuery,
}).strict();

const action = z.object({
    label: text(100),
    href: text(1000),
}).strict()
    .transform((value, context) => {
        const normalized =
            normalizeSupportArticleAction(value);

        if (!normalized) {
            context.addIssue({
                code: 'custom',
                message: 'Invalid support action destination.',
            });

            return z.NEVER;
        }

        return normalized;
    })
    .nullable();

const faqFields = {
    category: text(150),
    question: text(500),
    answer: text(20000),
    sortOrder,
    isPublished: z.boolean(),
};

const categoryFields = {
    slug,
    title: text(200),
    description: nullableText(1000),
    icon: nullableText(50),
    isActive: z.boolean(),
    isFeatured: z.boolean(),
    sortOrder,
};

const articleFields = {
    categoryId: identifier,
    slug,
    title: text(300),
    question: nullableText(500),
    excerpt: nullableText(500),
    answer: nullableText(20000),

    paragraphs: z.array(
        text(5000),
    ).max(100).nullable(),

    keywords: z.array(
        text(100),
    ).max(50).nullable(),

    tags: z.array(
        text(100),
    ).max(30).nullable(),

    action,

    isFeatured: z.boolean(),
    isPopular: z.boolean(),
    sortOrder,
    status: articleStatus,
};

const createFaq = z.object({
    category: faqFields.category,
    question: faqFields.question,
    answer: faqFields.answer,
    sortOrder: sortOrder.optional().default(0),

    isPublished: z.boolean()
        .optional()
        .default(false),
}).strict();

const createCategory = z.object({
    slug,
    title: categoryFields.title,

    description: categoryFields.description
        .optional().default(null),

    icon: categoryFields.icon
        .optional().default(null),

    isActive: z.boolean()
        .optional().default(false),

    isFeatured: z.boolean()
        .optional().default(false),

    sortOrder: sortOrder
        .optional().default(0),
}).strict();

const createArticle = z.object({
    categoryId: identifier,
    slug,
    title: articleFields.title,

    question: articleFields.question
        .optional().default(null),

    excerpt: articleFields.excerpt
        .optional().default(null),

    answer: articleFields.answer
        .optional().default(null),

    paragraphs: articleFields.paragraphs
        .optional().default(null),

    keywords: articleFields.keywords
        .optional().default(null),

    tags: articleFields.tags
        .optional().default(null),

    action: action.optional().default(null),

    isFeatured: z.boolean()
        .optional().default(false),

    isPopular: z.boolean()
        .optional().default(false),

    sortOrder: sortOrder
        .optional().default(0),

    status: articleStatus
        .optional().default('draft'),
}).strict();

function updateSchema(fields) {
    return z.object(fields)
        .partial()
        .strict()
        .refine(
            (value) => Object.keys(value).length > 0,
            'At least one field is required.',
        );
}

function validate(location, schema, key) {
    return (req, res, next) => {
        try {
            const result = schema.safeParse(
                req[location],
            );

            if (!result.success) {
                throw new ApiError(
                    422,
                    'Invalid support administration request.',
                    {
                        code: 'ADMIN_SUPPORT_VALIDATION_FAILED',

                        details: result.error.issues.map(
                            (issue) => ({
                                field: issue.path.join('.'),
                                message: issue.message,
                            }),
                        ),
                    },
                );
            }

            req.adminSupportInput ??= {};
            req.adminSupportInput[key] = result.data;

            next();
        } catch (error) {
            next(error);
        }
    };
}

export const validateId = validate(
    'params',
    z.object({ id: identifier }).strict(),
    'params',
);

export const validateMessageList = validate(
    'query', messageList, 'query',
);

export const validateFaqList = validate(
    'query', faqList, 'query',
);

export const validateCategoryList = validate(
    'query', categoryList, 'query',
);

export const validateArticleList = validate(
    'query', articleList, 'query',
);

export const validateMessageStatus = validate(
    'body',

    z.object({
        status: messageStatus,
        expectedStatus: messageStatus,
    }).strict(),

    'body',
);

export const validateCreateFaq = validate(
    'body', createFaq, 'body',
);

export const validateUpdateFaq = validate(
    'body', updateSchema(faqFields), 'body',
);

export const validateCreateCategory = validate(
    'body', createCategory, 'body',
);

export const validateUpdateCategory = validate(
    'body', updateSchema(categoryFields), 'body',
);

export const validateCreateArticle = validate(
    'body', createArticle, 'body',
);

export const validateUpdateArticle = validate(
    'body', updateSchema(articleFields), 'body',
);

export const validateArticleStatus = validate(
    'body',

    z.object({
        status: articleStatus,
    }).strict(),

    'body',
);
