import { ApiError } from '../../../utils/api-error.js';

import {
    ORDER_STATUS_TRANSITIONS,
} from '../orders.repository.js';

import {
    getAdminOrdersOverview,
    listAdminOrders,
    getAdminOrderDetails,
    getAdminOrderPayments,
    getAdminOrderInventory,
} from './orders.repository.js';

function unavailable(message, code, blockers) {
    throw new ApiError(503, message, {
        code,
        details: { blockers },
    });
}

async function execute(operation) {
    try {
        return await operation();
    } catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }

        if (
            error?.code === 'ER_NO_SUCH_TABLE'
            || error?.code === 'ER_BAD_FIELD_ERROR'
        ) {
            throw new ApiError(
                503,
                'The order database schema is not ready.',
                {
                    code: 'ORDERS_SCHEMA_NOT_READY',
                    cause: error,
                },
            );
        }

        throw error;
    }
}

export function getOrdersOverview() {
    return execute(() => getAdminOrdersOverview());
}

export function getOrdersList(options) {
    return execute(() => listAdminOrders(options));
}

export function getOrderDetails(orderId) {
    return execute(() => getAdminOrderDetails(orderId));
}

export function getOrderPayments(orderId) {
    return execute(() => getAdminOrderPayments(orderId));
}

export function getOrderInventory(orderId) {
    return execute(() => getAdminOrderInventory(orderId));
}

export function changeOrderStatus({
    orderId,
    status,
}) {
    return execute(async () => {
        const order = await getAdminOrderDetails(orderId);

        if (!status) {
            throw new ApiError(
                400,
                'Order status is required.',
                { code: 'ORDER_STATUS_REQUIRED' },
            );
        }

        if (
            !ORDER_STATUS_TRANSITIONS[order.status]
                ?.includes(status)
        ) {
            throw new ApiError(
                409,
                'The requested order transition is invalid.',
                { code: 'INVALID_ORDER_TRANSITION' },
            );
        }

        unavailable(
            'Order status updates are not yet operational.',
            'ADMIN_ORDER_STATUS_UNAVAILABLE',
            [
                'VERIFIED_PAYMENT_SETTLEMENT_REQUIRED',
                'INVENTORY_COMMIT_VERIFICATION_REQUIRED',
                'ORDER_STATUS_AUDIT_REQUIRED',
            ],
        );
    });
}

export function cancelOrder({
    orderId,
    reason,
}) {
    return execute(async () => {
        const order = await getAdminOrderDetails(orderId);

        if (!reason) {
            throw new ApiError(
                400,
                'Cancellation reason is required.',
                { code: 'ORDER_CANCELLATION_REASON_REQUIRED' },
            );
        }

        if (
            order.status !== 'pending_payment'
            || !['unpaid', 'failed'].includes(
                order.paymentStatus,
            )
        ) {
            throw new ApiError(
                409,
                'This order requires a different cancellation or refund workflow.',
                { code: 'ORDER_NOT_CANCELLABLE' },
            );
        }

        unavailable(
            'Transactional order cancellation is not yet operational.',
            'ADMIN_ORDER_CANCELLATION_UNAVAILABLE',
            order.cancellation.blockers,
        );
    });
}

export function fulfilOrder({
    orderId,
    trackingNumber,
    trackingUrl,
}) {
    return execute(async () => {
        const order = await getAdminOrderDetails(orderId);

        if (order.status !== 'processing') {
            throw new ApiError(
                409,
                'Only processing orders can be dispatched.',
                { code: 'ORDER_NOT_READY_FOR_FULFILMENT' },
            );
        }

        unavailable(
            'Order fulfilment is not yet operational.',
            'ADMIN_ORDER_FULFILMENT_UNAVAILABLE',
            [
                'VERIFIED_PAYMENT_SETTLEMENT_REQUIRED',
                'INVENTORY_COMMIT_VERIFICATION_REQUIRED',
                'SHIPMENT_LIFECYCLE_REQUIRED',
            ],
        );
    });
}
