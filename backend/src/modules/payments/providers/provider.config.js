// Payment-provider configuration foundation. No network calls or activation.
const DEFINITIONS = Object.freeze({
    mpesa: Object.freeze({
        provider: 'daraja',
        keys: Object.freeze([
            'MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET',
            'MPESA_SHORTCODE', 'MPESA_PASSKEY', 'MPESA_CALLBACK_URL',
        ]),
        callback: 'MPESA_CALLBACK_URL',
    }),
    card: Object.freeze({
        provider: 'paystack',
        keys: Object.freeze([
            'PAYSTACK_PUBLIC_KEY', 'PAYSTACK_SECRET_KEY', 'PAYSTACK_CALLBACK_URL',
        ]),
        callback: 'PAYSTACK_CALLBACK_URL',
    }),
});

export const SUPPORTED_PROVIDER_METHODS = Object.freeze(Object.keys(DEFINITIONS));
export const PROVIDER_EXECUTION_ENABLED = false;

function value(env, key) {
    return typeof env[key] === 'string' ? env[key].trim() : '';
}

function validCallback(raw) {
    try {
        const url = new URL(raw);
        return url.protocol === 'https:' && !!url.hostname
            && !url.username && !url.password && !url.hash;
    } catch {
        return false;
    }
}

// This is safe for diagnostics: it contains names and flags, never credential values.
export function inspectPaymentProviders(env = process.env) {
    const mode = value(env, 'PAYMENT_PROVIDER_MODE') || 'test';
    const modeValid = ['test', 'live'].includes(mode);
    const cardProvider = value(env, 'CARD_PAYMENT_PROVIDER') || 'paystack';
    const mpesaEnvironment = value(env, 'MPESA_ENVIRONMENT') || 'sandbox';
    const providers = SUPPORTED_PROVIDER_METHODS.map((method) => {
        const definition = DEFINITIONS[method];
        const missing = definition.keys.filter((key) => !value(env, key));
        const invalid = [];
        const callback = value(env, definition.callback);
        if (callback && !validCallback(callback)) invalid.push(definition.callback);
        if (method === 'mpesa') {
            if (!['sandbox', 'production'].includes(mpesaEnvironment)
                || (modeValid && (mode === 'live') !== (mpesaEnvironment === 'production'))) {
                invalid.push('MPESA_ENVIRONMENT');
            }
            const shortcode = value(env, 'MPESA_SHORTCODE');
            if (shortcode && !/^\d{5,10}$/.test(shortcode)) invalid.push('MPESA_SHORTCODE');
        }
        if (method === 'card' && cardProvider !== 'paystack') {
            invalid.push('CARD_PAYMENT_PROVIDER');
        }
        if (!modeValid) invalid.push('PAYMENT_PROVIDER_MODE');
        return Object.freeze({
            method, provider: definition.provider,
            configured: missing.length === 0 && invalid.length === 0,
            missing: Object.freeze(missing),
            invalid: Object.freeze(invalid),
            available: false,
        });
    });
    return Object.freeze({
        mode: modeValid ? mode : 'invalid',
        executionEnabled: PROVIDER_EXECUTION_ENABLED,
        cashOnDeliveryEnabled: false,
        providers: Object.freeze(providers),
    });
}
