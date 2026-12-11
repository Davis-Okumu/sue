import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

const empty = z.object({}).strict();

const idSchema = z.string().refine(
    (value) =>
        /^[1-9]\d{0,19}$/u.test(value)
        && BigInt(value) <= 18446744073709551615n,
    'Invalid delivery method identifier.',
);

const params = z.object({
    id: idSchema,
}).strict();

const text = (maximum) =>
    z.string()
        .trim()
        .max(maximum)
        .refine(
            (value) => !/[<>\u0000-\u001f\u007f]/u.test(value),
            'Invalid text.',
        );

const money = z.string()
    .regex(/^\d{1,10}(?:\.\d{1,2})?$/u)
    .transform((value) => {
        const [whole, fraction = ''] = value.split('.');

        return `${BigInt(whole)}.${fraction.padEnd(2, '0')}`;
    });

const code = z.string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9_-]{0,49}$/u);

const fields = {
    name: text(150).min(1),

    description: text(1000).nullable(),

    price: money,

    estimatedDelivery: text(150).nullable(),

    sortOrder: z.number().int().min(0).max(2147483647),
};

const createSchema = z.object({
    ...fields,

    description: fields.description.optional().default(null),

    estimatedDelivery:
        fields.estimatedDelivery.optional().default(null),

    sortOrder: fields.sortOrder.optional().default(0),

    code,

    isPickup: z.boolean().optional().default(false),
}).strict();

const updateSchema = z.object(fields)
    .partial()
    .strict()
    .refine(
        (value) => Object.keys(value).length > 0,
        'Provide at least one editable field.',
    );

const statusSchema = z.object({
    isActive: z.boolean(),
}).strict();

function validate({
    parameterSchema = empty,
    bodySchema = empty,
} = {}) {
    return (req, res, next) => {
        try {
            req.adminDeliveryInput = {
                params: parameterSchema.parse(req.params ?? {}),
                query: empty.parse(req.query ?? {}),
                body: bodySchema.parse(req.body ?? {}),
            };

            next();
        } catch (error) {
            next(
                error instanceof z.ZodError
                    ? ApiError.badRequest(
                        'Invalid delivery administration request.',
                        'ADMIN_DELIVERY_VALIDATION_FAILED',
                        error.issues,
                    )
                    : error,
            );
        }
    };
}

export const validateDeliveryList = validate();

export const validateDeliveryOverview = validate();

export const validateDeliveryDetails = validate({
    parameterSchema: params,
});

export const validateDeliveryCreate = validate({
    bodySchema: createSchema,
});

export const validateDeliveryUpdate = validate({
    parameterSchema: params,
    bodySchema: updateSchema,
});

export const validateDeliveryStatus = validate({
    parameterSchema: params,
    bodySchema: statusSchema,
});
