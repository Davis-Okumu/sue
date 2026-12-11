import test from 'node:test';
import assert from 'node:assert/strict';
import { sandboxCheckoutPolicy, validateSandboxSelection } from '../../src/modules/payments/providers/sandbox-checkout.policy.js';
const env = { PAYMENT_SANDBOX_CHECKOUT_ENABLED: 'true', PAYMENT_SANDBOX_ORDER_IDS: '12,13', PAYMENT_PROVIDER_MODE: 'test' };
test('sandbox defaults disabled, production and live cannot enable', () => {
    assert.equal(sandboxCheckoutPolicy({ nonProduction: true, sandboxEnabled: true }).enabled, false);
    assert.equal(sandboxCheckoutPolicy({ nonProduction: false, sandboxEnabled: true, env }).enabled, false);
    assert.equal(sandboxCheckoutPolicy({ nonProduction: true, sandboxEnabled: true, env: { ...env, PAYMENT_PROVIDER_MODE: 'live' } }).enabled, false);
});
test('only designated test orders and supported methods are accepted', () => {
    const policy = sandboxCheckoutPolicy({ nonProduction: true, sandboxEnabled: true, env });
    assert.deepEqual(validateSandboxSelection('12', 'card', policy), { orderId: '12', method: 'card' });
    assert.throws(() => validateSandboxSelection('15', 'card', policy), /SANDBOX_ORDER_NOT_ALLOWED/);
    assert.throws(() => validateSandboxSelection('12', 'cash_on_delivery', policy), /SANDBOX_METHOD_NOT_ALLOWED/);
    assert.equal(policy.descriptor.live, false);
});
