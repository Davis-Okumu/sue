import { ApiError } from '../../../utils/api-error.js';

import {
    getAdminPaymentsOverview,
    listAdminPayments,
    getAdminPaymentDetails,
} from './payments.repository.js';

function unavailable(message, code, blockers) {
    throw new ApiError(503, message, {
        code,
        details: { blockers },
        isOperational: true,
        expose: true,
    });
}

export function getPaymentsOverview(options) {
    return getAdminPaymentsOverview(options);
}

export function getPaymentsList(options) {
    return listAdminPayments(options);
}

export async function getRefundsList(options) {
    const result = await listAdminPayments({
        ...options,
        status: 'refunded',
    });

    return {
        ...result,

        refundExecutionAvailable: false,
        refundHistoryAvailable: false,

        recordsRepresentVerifiedRefunds: false,

        notice:
            'Refunded payment records do not establish verified provider refunds.',
    };
}

export function getPaymentDetails(paymentId) {
    return getAdminPaymentDetails(paymentId);
}

export async function refundPayment({
    paymentId,
    reason,
}) {
    const payment = await getAdminPaymentDetails(
        paymentId,
    );

    if (!reason) {
        throw new ApiError(
            400,
            'A refund reason is required.',
            { code: 'REFUND_REASON_REQUIRED' },
        );
    }

    if (payment.status === 'refunded') {
        throw new ApiError(
            409,
            'This payment is already recorded as refunded.',
            { code: 'PAYMENT_ALREADY_REFUNDED' },
        );
    }

    if (payment.isTest) {
        throw new ApiError(
            409,
            'Sandbox payments cannot receive financial refunds.',
            { code: 'SANDBOX_REFUND_UNSUPPORTED' },
        );
    }

    if (payment.status !== 'completed') {
        throw new ApiError(
            409,
            'Only verified completed payments may be refunded.',
            { code: 'PAYMENT_NOT_REFUNDABLE' },
        );
    }

    unavailable(
        'Refund processing is not yet operational.',
        'ADMIN_REFUND_UNAVAILABLE',
        [
            'LIVE_PAYMENT_SCHEMA_REQUIRED',
            'VERIFIED_PAYMENT_SETTLEMENT_REQUIRED',
            'REFUND_PERSISTENCE_REQUIRED',
            'REFUND_PROVIDER_INTEGRATION_REQUIRED',
            'REFUND_IDEMPOTENCY_REQUIRED',
            'PARENT_REFUND_LIFECYCLE_REQUIRED',
        ],
    );
}

export async function reconcilePayment({ paymentId }) {
    const payment = await getAdminPaymentDetails(
        paymentId,
    );

    if (payment.isTest) {
        throw new ApiError(
            409,
            'Sandbox payments cannot be reconciled with live payment providers.',
            { code: 'SANDBOX_RECONCILIATION_UNSUPPORTED' },
        );
    }

    unavailable(
        'Live payment reconciliation is not yet operational.',
        'ADMIN_PAYMENT_RECONCILIATION_UNAVAILABLE',
        [
            'LIVE_PAYMENT_SCHEMA_REQUIRED',
            'PAYMENT_PROVIDER_ADAPTER_REQUIRED',
            'PROVIDER_VERIFICATION_REQUIRED',
            'PAYMENT_EVENT_PERSISTENCE_REQUIRED',
            'PERSISTENT_IDEMPOTENCY_REQUIRED',
            'PARENT_SETTLEMENT_INTEGRATION_REQUIRED',
        ],
    );
}
