import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

import {
    contentPageKeySchema,
    contentImageUrlSchema,
} from '../content.validation.js';

const empty = z.object({}).strict();

const params = z.object({
    pageKey: contentPageKeySchema,
}).strict();

const plainText = (maximum) =>
    z.string()
        .trim()
        .max(maximum)
        .refine(
            (value) => !/[<>\u0000-\u001f\u007f]/u.test(value),
            'Invalid text.',
        );

const updateSchema = z.object({
    title: plainText(255).min(1).optional(),

    seoTitle: plainText(255).nullable().optional(),

    seoDescription: plainText(500).nullable().optional(),

    ogImage: contentImageUrlSchema.nullable().optional(),
}).strict().refine(
    (value) => Object.keys(value).length > 0,
    'Provide at least one editable field.',
);

function validate({
    parameterSchema = empty,
    bodySchema = empty,
} = {}) {
    return (req, res, next) => {
        try {
            req.adminContentInput = {
                params: parameterSchema.parse(req.params ?? {}),
                query: empty.parse(req.query ?? {}),
                body: bodySchema.parse(req.body ?? {}),
            };

            next();
        } catch (error) {
            next(
                error instanceof z.ZodError
                    ? ApiError.badRequest(
                        'Invalid content administration request.',
                        'ADMIN_CONTENT_VALIDATION_FAILED',
                        error.issues,
                    )
                    : error,
            );
        }
    };
}

export const validateContentList = validate();

export const validateContentDetails = validate({
    parameterSchema: params,
});

export const validateContentUpdate = validate({
    parameterSchema: params,
    bodySchema: updateSchema,
});
