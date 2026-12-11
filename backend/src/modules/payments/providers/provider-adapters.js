import { inspectPaymentProviders } from './provider.config.js';

const MPESA = 'https://sandbox.safaricom.co.ke';
const CARD = 'https://api.paystack.co';
const fail = code => { throw new Error(code); };
const envValue = (env, key) => String(env[key] ?? '').trim();
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9._=-]{1,191}$/.test(value);

function configuration(env, method) {
    const readiness = inspectPaymentProviders(env);
    if (readiness.mode !== 'test') fail('TEST_MODE_REQUIRED');
    if (!readiness.providers.find(p => p.method === method)?.configured) {
        fail('PROVIDER_CONFIGURATION_INCOMPLETE');
    }
}

function payment(attempt, method) {
    if (attempt?.method !== method || attempt.execution_mode !== 'test'
        || attempt.currency !== 'KES'
        || typeof attempt.local_reference !== 'string'
        || !/^[0-9a-f-]{36}$/i.test(attempt.local_reference)) fail('INVALID_TEST_ATTEMPT');
    const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(attempt.amount));
    if (!match) fail('INVALID_AMOUNT');
    const minor = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
    if (!Number.isSafeInteger(minor) || minor <= 0) fail('INVALID_AMOUNT');
    return minor;
}

async function request(fetchImpl, url, options) {
    try {
        const response = await fetchImpl(url, {
            ...options, redirect: 'error', signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) fail('PROVIDER_HTTP_ERROR');
        const data = await response.json();
        if (!data || typeof data !== 'object') fail('PROVIDER_RESPONSE_INVALID');
        return data;
    } catch {
        // A transport failure is ambiguous. Do not retry an initiation automatically.
        fail('PROVIDER_REQUEST_UNCONFIRMED');
    }
}

const headers = token => ({
    Authorization: 'Bearer ' + token,
    'Content-Type': 'application/json',
});

export function createSandboxPaystack({ env = process.env, fetchImpl = fetch } = {}) {
    configuration(env, 'card');
    const secret = envValue(env, 'PAYSTACK_SECRET_KEY');
    if (!secret.startsWith('sk_test_') || !envValue(env, 'PAYSTACK_PUBLIC_KEY').startsWith('pk_test_')) {
        fail('PAYSTACK_TEST_KEYS_REQUIRED');
    }
    const callback = envValue(env, 'PAYSTACK_CALLBACK_URL');
    return Object.freeze({
        async initiate(attempt, email) {
            const amount = payment(attempt, 'card');
            if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                fail('INVALID_CUSTOMER_EMAIL');
            }
            const result = await request(fetchImpl, CARD + '/transaction/initialize', {
                method: 'POST', headers: headers(secret),
                body: JSON.stringify({
                    email, amount, currency: 'KES', channels: ['card'],
                    reference: attempt.local_reference, callback_url: callback,
                }),
            });
            const data = result.data;
            let checkout;
            try { checkout = new URL(data?.authorization_url); } catch { fail('PROVIDER_RESPONSE_INVALID'); }
            if (result.status !== true || data.reference !== attempt.local_reference
                || checkout.origin !== 'https://checkout.paystack.com'
                || checkout.username || checkout.password) fail('PROVIDER_RESPONSE_INVALID');
            return { state: 'submitted', providerReference: data.reference, checkoutUrl: checkout.href };
        },
        async verify(attempt) {
            const amount = payment(attempt, 'card');
            const result = await request(fetchImpl, CARD + '/transaction/verify/' +
                encodeURIComponent(attempt.local_reference), { method: 'GET', headers: headers(secret) });
            const data = result.data;
            if (result.status !== true || data?.reference !== attempt.local_reference
                || data.domain !== 'test' || data.currency !== 'KES'
                || data.amount !== amount || data.channel !== 'card') {
                return { state: 'indeterminate', verified: false };
            }
            return {
                state: data.status === 'success' ? 'confirmed' : 'indeterminate',
                verified: data.status === 'success',
            };
        },
    });
}

export function createSandboxDaraja({ env = process.env, fetchImpl = fetch, clock = () => new Date() } = {}) {
    configuration(env, 'mpesa');
    if ((envValue(env, 'MPESA_ENVIRONMENT') || 'sandbox') !== 'sandbox') fail('SANDBOX_REQUIRED');
    const shortcode = envValue(env, 'MPESA_SHORTCODE');
    const passkey = envValue(env, 'MPESA_PASSKEY');
    const credentials = Buffer.from(envValue(env, 'MPESA_CONSUMER_KEY') + ':' +
        envValue(env, 'MPESA_CONSUMER_SECRET')).toString('base64');
    const callback = envValue(env, 'MPESA_CALLBACK_URL');

    async function submit(path, body) {
        const auth = await request(fetchImpl, MPESA + '/oauth/v1/generate?grant_type=client_credentials', {
            method: 'GET', headers: { Authorization: 'Basic ' + credentials },
        });
        if (typeof auth.access_token !== 'string' || !auth.access_token) fail('PROVIDER_AUTH_FAILED');
        const timestamp = new Date(clock().getTime() + 10800000).toISOString().replace(/\D/g, '').slice(0, 14);
        const password = Buffer.from(shortcode + passkey + timestamp).toString('base64');
        return request(fetchImpl, MPESA + path, {
            method: 'POST', headers: headers(auth.access_token),
            body: JSON.stringify({ BusinessShortCode: shortcode, Password: password, Timestamp: timestamp, ...body }),
        });
    }
    return Object.freeze({
        async initiate(attempt, phone) {
            const minor = payment(attempt, 'mpesa');
            if (minor % 100 !== 0) fail('MPESA_WHOLE_SHILLINGS_REQUIRED');
            if (typeof phone !== 'string' || !/^254[17]\d{8}$/.test(phone)) fail('INVALID_MPESA_PHONE');
            const data = await submit('/mpesa/stkpush/v1/processrequest', {
                TransactionType: 'CustomerPayBillOnline', Amount: minor / 100,
                PartyA: phone, PartyB: shortcode, PhoneNumber: phone,
                CallBackURL: callback, AccountReference: attempt.local_reference.replace(/-/g, '').slice(0, 12),
                TransactionDesc: 'SUE payment',
            });
            if (String(data.ResponseCode) !== '0' || !identifier(data.CheckoutRequestID)) fail('PROVIDER_RESPONSE_INVALID');
            return { state: 'submitted', providerReference: data.CheckoutRequestID };
        },
        async verify(attempt) {
            payment(attempt, 'mpesa');
            if (!identifier(attempt.provider_reference)) fail('PROVIDER_REFERENCE_REQUIRED');
            const data = await submit('/mpesa/stkpushquery/v1/query', {
                CheckoutRequestID: attempt.provider_reference,
            });
            // Query result alone does not verify the amount/receipt. Never settle here.
            return {
                state: 'indeterminate', verified: false,
                querySucceeded: data.CheckoutRequestID === attempt.provider_reference && String(data.ResultCode) === '0',
            };
        },
    });
}
