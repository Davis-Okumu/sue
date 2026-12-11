import {
    asyncHandler,
} from '../../../utils/async-handler.js';

import {
    validateInventoryId,
    validateInventoryOverview,
    validateInventoryList,
    validateInventoryMovements,
    validateInventoryReservations,
    validateInventoryRestock,
    validateInventoryAdjustment,
} from './inventory.validation.js';

import {
    getInventoryOverview,
    getInventoryList,
    getInventoryBook,
    getInventoryMovements,
    getInventoryReservations,
    changeInventoryStock,
} from './inventory.service.js';

function respond(res, data, message = null) {
    return res.status(200).json({
        success: true,
        ...(message ? { message } : {}),
        data,
    });
}

export const getInventoryOverviewController = asyncHandler(
    async (req, res) => {
        const options = validateInventoryOverview(req.query);

        return respond(
            res,
            await getInventoryOverview(options),
        );
    },
);

export const listInventoryController = asyncHandler(
    async (req, res) => {
        const options = validateInventoryList(req.query);

        return respond(
            res,
            await getInventoryList(options),
        );
    },
);

export const getInventoryBookController = asyncHandler(
    async (req, res) => {
        const bookId = validateInventoryId(req.params.bookId);

        return respond(
            res,
            await getInventoryBook(bookId),
        );
    },
);

export const listInventoryMovementsController = asyncHandler(
    async (req, res) => {
        const options = validateInventoryMovements(req.query);

        return respond(
            res,
            await getInventoryMovements(options),
        );
    },
);

export const listBookInventoryMovementsController = asyncHandler(
    async (req, res) => {
        const bookId = validateInventoryId(req.params.bookId);

        const options = validateInventoryMovements({
            ...req.query,
            bookId,
        });

        await getInventoryBook(bookId);

        return respond(
            res,
            await getInventoryMovements(options),
        );
    },
);

export const listInventoryReservationsController = asyncHandler(
    async (req, res) => {
        const options = validateInventoryReservations(req.query);

        return respond(
            res,
            await getInventoryReservations(options),
        );
    },
);

export const restockInventoryController = asyncHandler(
    async (req, res) => {
        const result = await changeInventoryStock({
            adminId: req.admin?.id,
            bookId: validateInventoryId(req.params.bookId),
            operation: validateInventoryRestock(req.body),
        });

        return respond(
            res,
            result,
            result.replayed
                ? 'Stock operation already recorded.'
                : 'Inventory restocked successfully.',
        );
    },
);

export const adjustInventoryController = asyncHandler(
    async (req, res) => {
        const result = await changeInventoryStock({
            adminId: req.admin?.id,
            bookId: validateInventoryId(req.params.bookId),
            operation: validateInventoryAdjustment(req.body),
        });

        return respond(
            res,
            result,
            result.replayed
                ? 'Stock operation already recorded.'
                : 'Inventory adjusted successfully.',
        );
    },
);
