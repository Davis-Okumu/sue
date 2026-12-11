import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createSandboxDaraja, createSandboxPaystack } from '../../src/modules/payments/providers/provider-adapters.js';
import { verifyPaystackWebhook, readMpesaCallbackHint } from '../../src/modules/payments/providers/provider-webhook-security.js';

const env = {
    PAYMENT_PROVIDER_MODE: 'test', MPESA_ENVIRONMENT: 'sandbox',
    MPESA_CONSUMER_KEY: 'fake', MPESA_CONSUMER_SECRET: 'fake', MPESA_SHORTCODE: '123456',
    MPESA_PASSKEY: 'fake', MPESA_CALLBACK_URL: 'https://example.test/mpesa',
    PAYSTACK_PUBLIC_KEY: 'pk_test_fake', PAYSTACK_SECRET_KEY: 'sk_test_fake',
    PAYSTACK_CALLBACK_URL: 'https://example.test/card',
};
const attempt = { local_reference: 'dd20e5ea-1f2a-4c8c-9d93-08019e2a0edb',
    execution_mode: 'test', amount: '50.00', currency: 'KES', method: 'card' };
const response = data => ({ ok: true, json: async () => data });
test('test card checkout uses server attempt amount and card channel', async () => {
    const adapter = createSandboxPaystack({ env, fetchImpl: async (url, options) => {
        assert.equal(url, 'https://api.paystack.co/transaction/initialize');
        const body = JSON.parse(options.body);
        assert.equal(body.amount, 5000);
        assert.deepEqual(body.channels, ['card']);
        return response({ status: true, data: { reference: attempt.local_reference,
            authorization_url: 'https://checkout.paystack.com/test' } });
    } });
    assert.equal((await adapter.initiate(attempt, 'test@example.test')).state, 'submitted');
});
test('card verification fails closed on amount or mode mismatch', async () => {
    for (const amount of [5000, 4999]) {
        const adapter = createSandboxPaystack({ env, fetchImpl: async () => response({ status: true,
            data: { reference: attempt.local_reference, domain: 'test', amount,
                currency: 'KES', channel: 'card', status: 'success' } }) });
        assert.equal((await adapter.verify(attempt)).verified, amount === 5000);
    }
    assert.throws(() => createSandboxPaystack({ env: { ...env, PAYSTACK_SECRET_KEY: 'sk_live_fake' } }));
    assert.throws(() => createSandboxDaraja({ env: { ...env, PAYMENT_PROVIDER_MODE: 'live' } }));
});
test('Daraja uses only sandbox and query is not settlement', async () => {
    const adapter = createSandboxDaraja({ env, fetchImpl: async (url, options) => {
        assert.ok(url.startsWith('https://sandbox.safaricom.co.ke/'));
        if (url.includes('/oauth/')) return response({ access_token: 'fake' });
        if (url.includes('/processrequest')) {
            assert.equal(JSON.parse(options.body).Amount, 50);
            return response({ ResponseCode: '0', CheckoutRequestID: 'ws_CO_test' });
        }
        return response({ ResultCode: '0', CheckoutRequestID: 'ws_CO_test' });
    } });
    const mpesa = { ...attempt, method: 'mpesa', provider_reference: 'ws_CO_test' };
    assert.equal((await adapter.initiate(mpesa, '254712345678')).providerReference, 'ws_CO_test');
    assert.deepEqual(await adapter.verify(mpesa), { state: 'indeterminate', verified: false, querySucceeded: true });
});
test('webhook raw body, expiry, downgrade and callback trust checks', () => {
    const rawBody = Buffer.from('{"event":"charge.success"}');
    const signingSecret = 'whsec_fake';
    const now = 1700000000;
    const hash = createHmac('sha512', signingSecret).update(now + '.').update(rawBody).digest('hex');
    const signature = 't=' + now + ',v1=whk_test:' + hash;
    const args = { rawBody, signingSecret, now, signature };
    assert.equal(verifyPaystackWebhook(args), true);
    assert.equal(verifyPaystackWebhook({ ...args, now: now + 301 }), false);
    assert.equal(verifyPaystackWebhook({ ...args, rawBody: Buffer.from('{}') }), false);
    const legacySignature = createHmac('sha512', env.PAYSTACK_SECRET_KEY).update(rawBody).digest('hex');
    assert.equal(verifyPaystackWebhook({ rawBody, legacySignature, testSecret: env.PAYSTACK_SECRET_KEY }), true);
    assert.equal(verifyPaystackWebhook({ rawBody, legacySignature, testSecret: env.PAYSTACK_SECRET_KEY, signature: 'bad' }), false);
    assert.deepEqual(readMpesaCallbackHint({ Body: { stkCallback: { CheckoutRequestID: 'ws_CO_test', ResultCode: 0 } } }),
        { providerReference: 'ws_CO_test', verificationRequired: true });
});
