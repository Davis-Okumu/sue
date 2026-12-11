// ==================================================
// HANDLER VALIDATION
// ==================================================

function validateHandler(handler) {
    if (typeof handler !== 'function') {
        throw new TypeError(
            'The supplied request handler must be a function.',
        );
    }
}

// ==================================================
// REJECTION NORMALIZATION
// ==================================================

function normalizeRejection(error) {
    if (error instanceof Error) {
        return error;
    }

    return new Error(
        'The request handler rejected with a non-Error value.',
        {
            cause: error,
        },
    );
}

// ==================================================
// ASYNCHRONOUS REQUEST HANDLER
// ==================================================

export function asyncHandler(handler) {
    validateHandler(handler);

    return function wrappedAsyncHandler(
        req,
        res,
        next,
    ) {
        return Promise.resolve()
            .then(() => handler(req, res, next))
            .catch((error) => {
                next(
                    normalizeRejection(error),
                );
            });
    };
}

// ==================================================
// ASYNCHRONOUS ERROR HANDLER
// ==================================================

export function asyncErrorHandler(handler) {
    validateHandler(handler);

    return function wrappedAsyncErrorHandler(
        error,
        req,
        res,
        next,
    ) {
        return Promise.resolve()
            .then(() => handler(
                error,
                req,
                res,
                next,
            ))
            .catch((handlerError) => {
                next(
                    normalizeRejection(
                        handlerError,
                    ),
                );
            });
    };
}

// ==================================================
// WRAP MULTIPLE REQUEST HANDLERS
// ==================================================

export function wrapHandlers(...handlers) {
    return handlers.map(
        (handler) => asyncHandler(handler),
    );
}

// ==================================================
// DEFAULT EXPORT
// ==================================================

export default asyncHandler;
