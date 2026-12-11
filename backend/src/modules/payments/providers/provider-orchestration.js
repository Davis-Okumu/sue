import { prepareTestProviderAttempt } from './provider-attempts.repository.js';
import { verifyPaystackWebhook, readMpesaCallbackHint } from './provider-webhook-security.js';

const fail = code => { throw new Error(code); };
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const ref = value => typeof value === 'string' && /^[A-Za-z0-9._=-]{1,191}$/.test(value);
const methodProvider = Object.freeze({ card: 'paystack', mpesa: 'daraja' });

function result(row, extra = {}) {
    return {
        reference: row.local_reference, method: row.method,
        state: row.state, test: true, settled: false, ...extra,
    };
}

async function lockAttempt(tx, reference) {
    if (!uuid(reference)) fail('INVALID_ATTEMPT_REFERENCE');
    const row = await tx.queryOne(
        'SELECT * FROM payment_provider_attempts WHERE local_reference = ? FOR UPDATE',
        [reference],
    );
    if (!row || row.execution_mode !== 'test' || !Object.hasOwn(methodProvider, row.method) || methodProvider[row.method] !== row.provider) {
        fail('TEST_ATTEMPT_NOT_FOUND');
    }
    return row;
}

async function change(tx, row, next, providerReference = row.provider_reference, checkoutUrl = row.checkout_url) {
    const update = await tx.execute(
        'UPDATE payment_provider_attempts SET state = ?, provider_reference = ?, checkout_url = ? WHERE id = ? AND state = ? AND execution_mode = ?',
        [next, providerReference ?? null, checkoutUrl ?? null, row.id, row.state, 'test'],
    );
    if (update.affectedRows !== 1) fail('ATTEMPT_STATE_CONFLICT');
    return { ...row, state: next, provider_reference: providerReference, checkout_url: checkoutUrl };
}

// Internal sandbox orchestration. No HTTP handlers are registered.
// Adapters are explicitly supplied; no default transport or provider credentials.
export function createTestPaymentOrchestrator({ transaction, repository, adapters }) {
    if (typeof transaction !== 'function' || !repository || !adapters) fail('DEPENDENCIES_REQUIRED');

    async function initiate({ customerId, paymentId, method, idempotencyKey, contact }) {
        if (!Object.hasOwn(methodProvider, method)) fail('METHOD_NOT_SUPPORTED');
        const adapter = adapters[method];
        if (!adapter || typeof adapter.initiate !== 'function') fail('ADAPTER_UNAVAILABLE');
        // All customer, target and pricing checks precede the claim.
        const claim = await transaction(async tx => {
            const { payment, target, ownershipVerified } = await repository.lockCustomerPayment(
                tx, { customerId, paymentId },
            );
            if (!ownershipVerified || payment.isTest !== true || payment.method !== method) fail('TEST_PAYMENT_REQUIRED');
            repository.assertPaymentTargetPayable(target);
            repository.assertAuthoritativePaymentAmount(target, {
                expectedAmount: payment.amount, expectedCurrency: payment.currency,
            });
            const prepared = await prepareTestProviderAttempt(tx, { paymentId: payment.id, method, idempotencyKey });
            // A replay never re-submits, even if the first request crashed.
            if (prepared.replayed) return { row: prepared.attempt, replay: true };
            return { row: await change(tx, prepared.attempt, 'indeterminate'), replay: false };
        });
        if (claim.replay) return result(claim.row, { replayed: true,
            ...(claim.row.method === 'card' && claim.row.state === 'submitted' && claim.row.checkout_url
                ? { checkoutUrl: claim.row.checkout_url } : {}),
        });
        let response;
        try {
            response = await adapter.initiate(claim.row, contact);
            if (response?.state !== 'submitted' || !ref(response.providerReference)) fail('INVALID_PROVIDER_RESPONSE');
            if (method === 'card') {
                const url = new URL(response.checkoutUrl);
                if (url.origin !== 'https://checkout.paystack.com' || url.username || url.password
                    || response.checkoutUrl.length > 2048 || response.providerReference !== claim.row.local_reference) fail('INVALID_PROVIDER_RESPONSE');
            }
        } catch {
            // Ambiguous dispatch remains indeterminate. Never retry automatically.
            return result(claim.row, { replayed: false, verificationRequired: true });
        }
        const saved = await transaction(async tx => {
            const row = await lockAttempt(tx, claim.row.local_reference);
            if (row.state !== 'indeterminate' || row.provider_reference != null) fail('ATTEMPT_STATE_CONFLICT');
            return change(tx, row, 'submitted', response.providerReference, method === 'card' ? response.checkoutUrl : null);
        });
        return result(saved, { replayed: false,
            ...(method === 'card' ? { checkoutUrl: response.checkoutUrl } : {}),
        });
    }

    async function verifyReference(reference) {
        const row = await transaction(tx => lockAttempt(tx, reference));
        if (row.state === 'confirmed') return result(row);
        if (!['submitted', 'indeterminate'].includes(row.state)) return result(row);
        const adapter = adapters[row.method];
        if (!adapter || typeof adapter.verify !== 'function') fail('ADAPTER_UNAVAILABLE');
        // M-Pesa queries require a provider reference; card lookup uses the local reference.
        if (row.method === 'mpesa' && !row.provider_reference) return result(row, { reviewRequired: true });
        let response;
        try { response = await adapter.verify(row); }
        catch { return result(row, { verificationRequired: true }); }
        // M-Pesa query alone is insufficient evidence of amount/receipt.
        if (row.method !== 'card' || response?.verified !== true || response.state !== 'confirmed') {
            return result(row, { verificationRequired: true });
        }
        return transaction(async tx => {
            const current = await lockAttempt(tx, reference);
            if (current.state === 'confirmed') return result(current);
            if (!['submitted', 'indeterminate'].includes(current.state)
                || current.amount !== row.amount || current.currency !== row.currency
                || current.method !== row.method || current.provider_reference !== row.provider_reference) {
                fail('ATTEMPT_CHANGED_DURING_VERIFICATION');
            }
            // Only the provider attempt is confirmed. Order, payment and inventory are untouched.
            return result(await change(tx, current, 'confirmed', current.local_reference));
        });
    }

    async function processCardHint(input) {
        if (!verifyPaystackWebhook(input)) fail('INVALID_WEBHOOK_SIGNATURE');
        let event;
        try { event = JSON.parse(input.rawBody.toString('utf8')); }
        catch { fail('INVALID_WEBHOOK_BODY'); }
        if (event?.event !== 'charge.success' || !uuid(event.data?.reference)) return { ignored: true };
        const row = await transaction(tx => lockAttempt(tx, event.data.reference));
        if (row.method !== 'card') fail('PROVIDER_MISMATCH');
        return verifyReference(row.local_reference);
    }

    async function processMpesaHint(body) {
        const hint = readMpesaCallbackHint(body);
        if (!hint) return { ignored: true };
        const row = await transaction(tx => tx.queryOne(
            'SELECT local_reference FROM payment_provider_attempts WHERE provider = ? AND execution_mode = ? AND provider_reference = ?',
            ['daraja', 'test', hint.providerReference],
        ));
        if (!row) return { ignored: true };
        return verifyReference(row.local_reference);
    }

    // Bounded recovery scan; read-only selection, then individually verified transitions.
    async function reconcileBatch(limit = 25) {
        if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail('INVALID_BATCH_LIMIT');
        const rows = await transaction(tx => tx.queryMany(
            'SELECT local_reference FROM payment_provider_attempts WHERE execution_mode = ? AND state IN (?, ?) ORDER BY updated_at, id LIMIT ?',
            ['test', 'submitted', 'indeterminate', limit],
        ));
        const outcomes = [];
        for (const row of rows) {
            try { outcomes.push(await verifyReference(row.local_reference)); }
            catch { outcomes.push({ reference: row.local_reference, reviewRequired: true }); }
        }
        return outcomes;
    }
    return Object.freeze({ initiate, verifyReference, processCardHint, processMpesaHint, reconcileBatch });
}
