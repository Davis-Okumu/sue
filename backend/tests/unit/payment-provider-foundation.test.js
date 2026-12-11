import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPaymentProviders } from '../../src/modules/payments/providers/provider.config.js';
import { prepareTestProviderAttempt } from '../../src/modules/payments/providers/provider-attempts.repository.js';

const sample = Object.freeze({
    MPESA_CONSUMER_KEY: 'example-key', MPESA_CONSUMER_SECRET: 'example-secret',
    MPESA_SHORTCODE: '123456', MPESA_PASSKEY: 'example-passkey',
    MPESA_CALLBACK_URL: 'https://example.test/mpesa',
    PAYSTACK_PUBLIC_KEY: 'example-public', PAYSTACK_SECRET_KEY: 'example-private',
    PAYSTACK_CALLBACK_URL: 'https://example.test/card',
});
test('no credentials: both methods unavailable and no cash', () => {
    const result = inspectPaymentProviders({});
    assert.equal(result.executionEnabled, false);
    assert.equal(result.cashOnDeliveryEnabled, false);
    assert.deepEqual(result.providers.map((p) => p.method), ['mpesa', 'card']);
    assert.ok(result.providers.every((p) => !p.configured && !p.available));
});
test('configured credentials are never disclosed or activated', () => {
    const result = inspectPaymentProviders(sample);
    assert.ok(result.providers.every((p) => p.configured && !p.available));
    const json = JSON.stringify(result);
    for (const secret of Object.values(sample)) assert.ok(!json.includes(secret));
});
test('invalid mode, callback, provider and environment are rejected', () => {
    const result = inspectPaymentProviders({
        ...sample, PAYMENT_PROVIDER_MODE: 'live',
        MPESA_CALLBACK_URL: 'http://example.test/callback', CARD_PAYMENT_PROVIDER: 'cash',
    });
    assert.deepEqual(result.providers[0].invalid, ['MPESA_CALLBACK_URL', 'MPESA_ENVIRONMENT']);
    assert.deepEqual(result.providers[1].invalid, ['CARD_PAYMENT_PROVIDER']);
    assert.ok(inspectPaymentProviders({ PAYMENT_PROVIDER_MODE: 'oops' }).providers.every(
        (p) => p.invalid.includes('PAYMENT_PROVIDER_MODE'),
    ));
});

const input = { paymentId: '123', method: 'mpesa', idempotencyKey: 'test-key-1234567890' };
function fakeTx({ payment = { method: 'mpesa', status: 'pending', is_test: 1,
    amount: '50.00', currency: 'KES' }, existing = null, active = null } = {}) {
    const writes = [];
    const reads = [];
    return {
        writes, reads,
        async queryOne(sql, params) {
            reads.push({ sql, params });
            if (sql.includes('FROM payments ')) return payment;
            if (sql.includes('idempotency_hash')) return existing;
            if (sql.includes('state IN')) return active;
            if (sql.includes('local_reference')) return { id: '1', local_reference: params[0] };
            throw Error('Unexpected query');
        },
        async execute(sql, params) { writes.push({ sql, params }); },
    };
}
test('prepares one test attempt with DB amount, lock, and hashed key', async () => {
    const tx = fakeTx();
    const result = await prepareTestProviderAttempt(tx, { ...input, amount: '1.00' });
    assert.equal(result.replayed, false);
    assert.equal(tx.writes.length, 1);
    assert.match(tx.reads[0].sql, /FOR UPDATE/);
    assert.match(tx.writes[0].sql, /'test'/);
    assert.equal(tx.writes[0].params[5], '50.00');
    assert.match(tx.writes[0].params[4], /^[0-9a-f]{64}$/);
    assert.ok(!tx.writes[0].params.includes(input.idempotencyKey));
});
test('idempotency replay does not write', async () => {
    const tx = fakeTx({ existing: { id: '1', method: 'mpesa', provider: 'daraja' } });
    assert.equal((await prepareTestProviderAttempt(tx, input)).replayed, true);
    assert.equal(tx.writes.length, 0);
});
test('refuses an in-flight attempt, live payment, cash and invalid ID', async () => {
    for (const [tx, candidate, code] of [
        [fakeTx({ active: { id: '2' } }), input, 'PAYMENT_ATTEMPT_IN_PROGRESS'],
        [fakeTx({ payment: { is_test: 0 } }), input, 'TEST_PAYMENT_REQUIRED'],
        [fakeTx(), { ...input, method: 'cash_on_delivery' }, 'UNSUPPORTED_PAYMENT_METHOD'],
        [fakeTx(), { ...input, paymentId: '18446744073709551616' }, 'INVALID_PAYMENT_ID'],
        [fakeTx(), { ...input, method: 'card' }, 'PAYMENT_METHOD_MISMATCH'],
        [fakeTx(), { ...input, idempotencyKey: 'short' }, 'INVALID_IDEMPOTENCY_KEY'],
    ]) {
        await assert.rejects(prepareTestProviderAttempt(tx, candidate), { code });
        assert.equal(tx.writes.length, 0);
    }
});
