import { ApiError } from '../../../utils/api-error.js';

import {
    InventoryRepositoryError,
} from '../inventory.repository.js';

import {
    assertInventorySchemaReady,
    normalizeInventoryServiceError,
    InventoryServiceError,
} from '../inventory.service.js';

import {
    getAdminInventoryOverview,
    listAdminInventory,
    findAdminBookInventory,
    listAdminInventoryMovements,
    listAdminInventoryReservations,
    applyAdminStockMovement,
} from './inventory.repository.js';

import {
    validateInventoryId,
} from './inventory.validation.js';

async function execute(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }

        if (
            error instanceof InventoryRepositoryError
            || error instanceof InventoryServiceError
        ) {
            const normalized = normalizeInventoryServiceError(error);

            throw new ApiError(
                normalized.statusCode,
                normalized.message,
                {
                    code: normalized.code,
                    cause: error,
                    details: normalized.details,
                },
            );
        }

        if (error?.code === 'ER_DUP_ENTRY') {
            throw new ApiError(
                409,
                'Duplicate stock operation. Retry with the original idempotency key.',
                {
                    code: 'ADMIN_INVENTORY_DUPLICATE_OPERATION',
                    cause: error,
                },
            );
        }

        if (
            error?.code === 'ER_LOCK_DEADLOCK'
            || error?.code === 'ER_LOCK_WAIT_TIMEOUT'
        ) {
            throw new ApiError(
                503,
                'Inventory is busy. Retry the same operation.',
                {
                    code: 'ADMIN_INVENTORY_BUSY',
                    retryable: true,
                    cause: error,
                },
            );
        }

        if (
            error?.code === 'ER_NO_SUCH_TABLE'
            || error?.code === 'ER_BAD_FIELD_ERROR'
        ) {
            throw new ApiError(
                503,
                'The inventory database schema is not ready.',
                {
                    code: 'INVENTORY_SCHEMA_NOT_READY',
                    cause: error,
                },
            );
        }

        throw error;
    }
}

export function getInventoryOverview(options) {
    return execute(() =>
        getAdminInventoryOverview(options),
    );
}

export function getInventoryList(options) {
    return execute(() =>
        listAdminInventory(options),
    );
}

export function getInventoryBook(bookId) {
    return execute(async () => {
        const result = await findAdminBookInventory(bookId);

        if (!result) {
            throw new ApiError(
                404,
                'Book not found.',
                { code: 'BOOK_NOT_FOUND' },
            );
        }

        return result;
    });
}

export function getInventoryMovements(options) {
    return execute(() =>
        listAdminInventoryMovements(options),
    );
}

export function getInventoryReservations(options) {
    return execute(() =>
        listAdminInventoryReservations(options),
    );
}

export function changeInventoryStock({
    adminId,
    bookId,
    operation,
}) {
    return execute(async () => {
        if (
            adminId === null
            || adminId === undefined
            || (
                typeof adminId === 'number'
                && !Number.isSafeInteger(adminId)
            )
        ) {
            throw new ApiError(
                401,
                'Administrator authentication required.',
                { code: 'ADMIN_AUTH_REQUIRED' },
            );
        }

        const actorId = validateInventoryId(
            String(adminId),
            'adminId',
        );

        const id = validateInventoryId(bookId);

        await assertInventorySchemaReady();

        return applyAdminStockMovement({
            ...operation,
            adminId: actorId,
            bookId: id,
        });
    });
}
