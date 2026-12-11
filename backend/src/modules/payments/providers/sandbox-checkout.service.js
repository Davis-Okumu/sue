import { randomUUID } from 'node:crypto';
import { IS_DEVELOPMENT, IS_TEST, paymentsConfig } from '../../../config/env.js';
import { withTransaction, queryMany } from '../../../config/database.js';
import { ApiError } from '../../../utils/api-error.js';
import * as repository from '../payments.repository.js';
import { createSandboxPaystack, createSandboxDaraja } from './provider-adapters.js';
import { composeInternalTestPaymentOrchestration } from './provider-orchestration.service.js';
import { sandboxCheckoutPolicy, validateSandboxSelection } from './sandbox-checkout.policy.js';

const policy = sandboxCheckoutPolicy({
    nonProduction: IS_DEVELOPMENT || IS_TEST, sandboxEnabled: paymentsConfig.sandboxEnabled, env: process.env,
});
function adapters() {
    const available = {};
    // Use only fixture contacts, never a customer's phone or card information.
    try {
        if (/^[^\s@]+@example\.(?:test|com)$/.test(process.env.PAYMENT_SANDBOX_CARD_EMAIL ?? '')) {
            available.card = createSandboxPaystack();
        }
    } catch { /* not configured */ }
    try {
        if (/^254[17]\d{8}$/.test(process.env.PAYMENT_SANDBOX_MPESA_PHONE ?? '')) {
            available.mpesa = createSandboxDaraja();
        }
    } catch { /* not configured */ }
    return available;
}
function guard(orderId) {
    if (!policy.allowsOrder(orderId)) throw ApiError.featureDisabled('Sandbox checkout is unavailable.');
}
export function sandboxCheckoutConfig(orderId) {
    if (!policy.allowsOrder(orderId)) return { enabled: false, sandbox: true, live: false, methods: [] };
    return { enabled: true, sandbox: true, live: false, methods: Object.keys(adapters()) };
}
export async function requireOwnedSandboxOrder(customerId, orderId) {
    guard(orderId);
    return withTransaction(tx => repository.lockCustomerPaymentTarget(tx, { customerId, orderId }));
}
export async function initiateSandboxOrder({ customerId, orderId, method }) {
    guard(orderId);
    try { validateSandboxSelection(orderId, method, policy); }
    catch { throw ApiError.badRequest('Select an available test method.'); }
    const available = adapters();
    if (!available[method]) {
        throw ApiError.badRequest('The selected test method is unavailable.');
    }
    // Serializes creation by order. A dedicated test order may exercise one method only.
    const paymentId = await withTransaction(async tx => {
        const target = await repository.lockCustomerPaymentTarget(tx, { customerId, orderId });
        repository.assertPaymentTargetPayable(target);
        if (target.currency !== 'KES') throw ApiError.badRequest('Only KES test orders are supported.');
        if (method === 'mpesa' && target.amountMinorUnits % 100 !== 0) {
            throw ApiError.badRequest('M-Pesa test orders require a whole-shilling amount.');
        }
        const records = await repository.lockTargetPaymentRecords(tx, target);
        if (records.length) {
            if (records.length !== 1 || records[0].isTest !== true || records[0].method !== method
                || records[0].status !== 'pending' || !records[0].paymentReference.startsWith('SUETEST-')) {
                throw ApiError.conflict('This test order already has a payment. Use a fresh test order.');
            }
            repository.assertAuthoritativePaymentAmount(target, { expectedAmount: records[0].amount, expectedCurrency: records[0].currency });
            return records[0].id;
        }
        repository.assertNoConflictingPaymentAttempts(target, records);
        const reference = 'SUETEST-' + randomUUID().toUpperCase();
        const inserted = await tx.execute(
            "INSERT INTO payments (payment_reference, order_id, method, amount, currency, status, is_test) VALUES (?, ?, ?, ?, ?, 'pending', TRUE)",
            [reference, target.id, method, target.amount, target.currency],
        );
        if (inserted.affectedRows !== 1) throw ApiError.internal('Unable to create test payment.');
        const created = await tx.queryOne('SELECT CAST(id AS CHAR) AS id FROM payments WHERE payment_reference = ?', [reference]);
        if (!created) throw ApiError.internal('Test payment record unavailable.');
        return created.id;
    });
    return composeInternalTestPaymentOrchestration(available).initiate({
        customerId, paymentId, method,
        idempotencyKey: 'sandbox-order-' + orderId + '-' + method,
        contact: method === 'card' ? process.env.PAYMENT_SANDBOX_CARD_EMAIL : process.env.PAYMENT_SANDBOX_MPESA_PHONE,
    });
}
export async function verifySandboxOrder({ customerId, orderId }) {
    guard(orderId);
    const reference = await withTransaction(async tx => {
        await repository.lockCustomerPaymentTarget(tx, { customerId, orderId });
        const row = await tx.queryOne(
            "SELECT a.local_reference FROM payment_provider_attempts a JOIN payments p ON p.id=a.payment_id WHERE p.order_id=? AND p.is_test=1 AND p.payment_reference LIKE 'SUETEST-%' AND a.execution_mode='test' ORDER BY a.id DESC LIMIT 1",
            [orderId],
        );
        return row?.local_reference;
    });
    if (!reference) throw ApiError.notFound('No test attempt has been created.');
    return composeInternalTestPaymentOrchestration(adapters()).verifyReference(reference);
}
export async function listSandboxAttempts() {
    if (!policy.enabled) return { enabled: false, items: [] };
    const items = await queryMany(
        "SELECT a.local_reference AS reference, CAST(p.order_id AS CHAR) AS orderId, a.method, a.state, a.amount, a.currency, a.updated_at AS updatedAt FROM payment_provider_attempts a JOIN payments p ON p.id=a.payment_id WHERE a.execution_mode='test' AND p.is_test=1 AND p.payment_reference LIKE 'SUETEST-%' ORDER BY a.id DESC LIMIT 50",
    );
    return { enabled: true, items };
}
