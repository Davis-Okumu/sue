import { z } from 'zod';

import { ApiError } from '../../../utils/api-error.js';

const empty = z.object({}).strict();

export function validateSettingsOverview(req, res, next) {
    try {
        empty.parse(req.query ?? {});
        empty.parse(req.params ?? {});
        empty.parse(req.body ?? {});

        next();
    } catch (error) {
        next(
            error instanceof z.ZodError
                ? ApiError.badRequest(
                    'Invalid settings request.',
                    'ADMIN_SETTINGS_VALIDATION_FAILED',
                    error.issues,
                )
                : error,
        );
    }
}
