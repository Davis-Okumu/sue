import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createTestPaymentOrchestrator } from '../../src/modules/payments/providers/provider-orchestration.js';

function fixture({ method = 'card', authorized = true, ambiguous = false, verified = true } = {}) {
    let row = null;
    let submissions = 0;
    let verifications = 0;
    const writes = [];
    const payment = { id: '9', method, status: 'pending', isTest: true, amount: '50.00', currency: 'KES' };
    const tx = {
        async queryOne(sql, args) {
            if (sql.includes('FROM payments ')) return { ...payment, is_test: 1 };
            if (sql.includes('idempotency_hash')) return row && row.idempotency_hash === args[1] ? row : null;
            if (sql.includes('state IN')) return row;
            if (sql.includes('provider_reference = ?')) return row?.provider_reference === args[2] ? row : null;
            if (sql.includes('local_reference')) return row?.local_reference === args[0] ? row : null;
            throw Error('Unexpected query');
        },
        async queryMany() { return row ? [{ local_reference: row.local_reference }] : []; },
        async execute(sql, args) {
            writes.push(sql);
            if (sql.startsWith('INSERT INTO payment_provider_attempts')) {
                row = { id: '1', payment_id: args[0], provider: args[1], method: args[2],
                    local_reference: args[3], idempotency_hash: args[4], amount: args[5],
                    currency: args[6], execution_mode: 'test', state: 'prepared', provider_reference: null };
            } else if (sql.startsWith('UPDATE payment_provider_attempts')) {
                assert.equal(row.state, args[4]);
                row = { ...row, state: args[0], provider_reference: args[1], checkout_url: args[2] };
            } else { throw Error('Unexpected write'); }
            return { affectedRows: 1 };
        },
    };
    const repository = {
        async lockCustomerPayment() { return { payment, target: {}, ownershipVerified: authorized }; },
        assertPaymentTargetPayable() {},
        assertAuthoritativePaymentAmount(_target, expected) { assert.equal(expected.expectedAmount, '50.00'); },
    };
    const adapter = {
        async initiate(attempt) {
            submissions++;
            assert.equal(attempt.state, 'indeterminate');
            if (ambiguous) throw Error('Timeout');
            return { state: 'submitted', providerReference: method === 'card' ? attempt.local_reference : 'ws_CO_test',
                checkoutUrl: 'https://checkout.paystack.com/test' };
        },
        async verify() { verifications++; return { verified, state: verified ? 'confirmed' : 'indeterminate' }; },
    };
    const service = createTestPaymentOrchestrator({
        transaction: callback => callback(tx), repository, adapters: { [method]: adapter },
    });
    return { service, writes, submissions: () => submissions, verifications: () => verifications,
        input: { customerId: '5', paymentId: '9', method, idempotencyKey: 'test-key-1234567890', contact: 'example@test.test' } };
}
test('ownership denial causes no writes or dispatch', async () => {
    const f = fixture({ authorized: false });
    await assert.rejects(f.service.initiate(f.input), /TEST_PAYMENT_REQUIRED/);
    assert.equal(f.submissions(), 0);
    assert.equal(f.writes.length, 0);
});
test('claim, submit, replay and verification touch attempt only', async () => {
    const f = fixture();
    const initial = await f.service.initiate(f.input);
    assert.equal(initial.state, 'submitted');
    const replay = await f.service.initiate(f.input);
    assert.equal(replay.replayed, true);
    assert.equal(replay.checkoutUrl, initial.checkoutUrl);
    assert.equal(f.submissions(), 1);
    const verified = await f.service.verifyReference(initial.reference);
    assert.equal(verified.state, 'confirmed');
    assert.equal(verified.settled, false);
    await f.service.verifyReference(initial.reference);
    assert.equal(f.verifications(), 1);
    assert.ok(f.writes.every(sql => /^(INSERT INTO|UPDATE) payment_provider_attempts/.test(sql)));
});
test('ambiguous request does not submit twice', async () => {
    const f = fixture({ ambiguous: true });
    const first = await f.service.initiate(f.input);
    assert.equal(first.state, 'indeterminate');
    assert.equal((await f.service.initiate(f.input)).replayed, true);
    assert.equal(f.submissions(), 1);
});
test('signed callback triggers verification, never direct settlement', async () => {
    const f = fixture({ verified: false });
    const first = await f.service.initiate(f.input);
    const rawBody = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: first.reference } }));
    const testSecret = 'sk_test_fake';
    await assert.rejects(f.service.processCardHint({ rawBody, testSecret, legacySignature: 'bad' }), /INVALID_WEBHOOK_SIGNATURE/);
    assert.equal(f.verifications(), 0);
    const legacySignature = createHmac('sha512', testSecret).update(rawBody).digest('hex');
    assert.equal((await f.service.processCardHint({ rawBody, testSecret, legacySignature })).state, 'submitted');
    assert.equal(f.verifications(), 1);
});
test('M-Pesa callback and reconciliation cannot confirm settlement', async () => {
    const f = fixture({ method: 'mpesa' });
    await f.service.initiate(f.input);
    const hint = await f.service.processMpesaHint({ Body: { stkCallback: { CheckoutRequestID: 'ws_CO_test', ResultCode: 0 } } });
    assert.equal(hint.state, 'submitted');
    const [outcome] = await f.service.reconcileBatch();
    assert.equal(outcome.settled, false);
    assert.equal(outcome.state, 'submitted');
    await assert.rejects(f.service.reconcileBatch(101), /INVALID_BATCH_LIMIT/);
});
