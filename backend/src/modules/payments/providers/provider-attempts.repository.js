import { createHash, randomUUID } from 'node:crypto';

const PROVIDERS = Object.freeze({ mpesa: 'daraja', card: 'paystack' });
const ACTIVE_STATES = ['prepared', 'submitted', 'indeterminate', 'confirmed'];

export class ProviderAttemptError extends Error {
    constructor(code) {
        super(code);
        this.name = 'ProviderAttemptError';
        this.code = code;
    }
}

function reject(code) {
    throw new ProviderAttemptError(code);
}

function normalizeId(value) {
    if (typeof value !== 'string' || !/^[1-9]\d{0,19}$/.test(value)
        || BigInt(value) > 18446744073709551615n) reject('INVALID_PAYMENT_ID');
    return value;
}

// Internal only: caller supplies an already authorized payment ID.
// No customer route, provider request, status update or settlement is registered.
export async function prepareTestProviderAttempt(
    transaction, { paymentId, method, idempotencyKey },
) {
    const id = normalizeId(paymentId);
    if (typeof method !== 'string' || !Object.hasOwn(PROVIDERS, method)) reject('UNSUPPORTED_PAYMENT_METHOD');
    if (typeof idempotencyKey !== 'string'
        || !/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
        reject('INVALID_IDEMPOTENCY_KEY');
    }
    const hash = createHash('sha256').update(idempotencyKey).digest('hex');
    const payment = await transaction.queryOne(
        'SELECT id, method, status, is_test, amount, currency FROM payments WHERE id = ? FOR UPDATE',
        [id],
    );
    if (!payment || Number(payment.is_test) !== 1) reject('TEST_PAYMENT_REQUIRED');
    if (payment.method !== method) reject('PAYMENT_METHOD_MISMATCH');

    const existing = await transaction.queryOne(
        'SELECT * FROM payment_provider_attempts WHERE payment_id = ? AND idempotency_hash = ? FOR UPDATE',
        [id, hash],
    );
    if (existing) {
        if (existing.method !== method || existing.provider !== PROVIDERS[method]) {
            reject('IDEMPOTENCY_CONFLICT');
        }
        return { attempt: existing, replayed: true };
    }
    if (payment.status !== 'pending') reject('PAYMENT_NOT_PENDING');
    // Parent row lock serializes attempt creation for the same payment.
    const active = await transaction.queryOne(
        'SELECT id FROM payment_provider_attempts WHERE payment_id = ? AND state IN (?, ?, ?, ?) LIMIT 1 FOR UPDATE',
        [id, ...ACTIVE_STATES],
    );
    if (active) reject('PAYMENT_ATTEMPT_IN_PROGRESS');
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(payment.amount))
        || Number(payment.amount) <= 0 || payment.currency !== 'KES') {
        reject('INVALID_PAYMENT_AMOUNT_OR_CURRENCY');
    }
    const reference = randomUUID();
    await transaction.execute(
        `INSERT INTO payment_provider_attempts
         (payment_id, provider, method, execution_mode, local_reference, idempotency_hash, amount, currency)
         VALUES (?, ?, ?, 'test', ?, ?, ?, ?)`,
        [id, PROVIDERS[method], method, reference, hash, payment.amount, payment.currency],
    );
    const attempt = await transaction.queryOne(
        'SELECT * FROM payment_provider_attempts WHERE local_reference = ?', [reference],
    );
    if (!attempt) reject('PAYMENT_ATTEMPT_NOT_PERSISTED');
    return { attempt, replayed: false };
}
