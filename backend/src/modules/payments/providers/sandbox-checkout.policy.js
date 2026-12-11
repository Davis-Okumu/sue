export function sandboxCheckoutPolicy({ nonProduction, sandboxEnabled, env = {} }) {
    const flag = env.PAYMENT_SANDBOX_CHECKOUT_ENABLED === 'true';
    const ids = new Set(String(env.PAYMENT_SANDBOX_ORDER_IDS ?? '').split(',')
        .map(value => value.trim()).filter(value => /^[1-9]\d{0,19}$/.test(value)));
    const enabled = nonProduction === true && sandboxEnabled === true && flag
        && (env.PAYMENT_PROVIDER_MODE ?? 'test') === 'test' && ids.size > 0;
    return Object.freeze({
        enabled,
        allowsOrder: id => enabled && typeof id === 'string' && ids.has(id),
        descriptor: Object.freeze({ sandbox: true, live: false, cash: false, enabled }),
    });
}

export function validateSandboxSelection(orderId, method, policy) {
    if (!policy.allowsOrder(orderId)) throw new Error('SANDBOX_ORDER_NOT_ALLOWED');
    if (!['card', 'mpesa'].includes(method)) throw new Error('SANDBOX_METHOD_NOT_ALLOWED');
    return { orderId, method };
}
