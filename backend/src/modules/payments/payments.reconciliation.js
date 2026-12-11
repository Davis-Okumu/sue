/* =========================================================
   SUE - Payment Reconciliation Service

   File:
   src/modules/payments/payments.reconciliation.js
========================================================= */

import {
    createHash,
} from 'node:crypto';


/* =========================================================
   1. RECONCILIATION CONSTANTS
========================================================= */

export const PAYMENT_RECONCILIATION_LIMITS =
    Object.freeze({
        DEFAULT_BATCH_SIZE: 25,

        MAX_BATCH_SIZE: 100,

        DEFAULT_MINIMUM_AGE_SECONDS: 120,

        DEFAULT_RETRY_DELAY_SECONDS: 300,

        MAX_RETRY_DELAY_SECONDS: 21600,

        MAX_ATTEMPTS: 20,

        MAX_REFERENCE_LENGTH: 255,
    });


export const PAYMENT_RECONCILIATION_PROVIDERS =
    Object.freeze({
        MPESA: 'mpesa',

        CARD_GATEWAY: 'card_gateway',
    });


export const PAYMENT_RECONCILIATION_STATUSES =
    Object.freeze({
        PENDING: 'pending',

        PROCESSING: 'processing',

        AUTHORIZED: 'authorized',

        PAID: 'paid',

        FAILED: 'failed',

        CANCELLED: 'cancelled',

        EXPIRED: 'expired',

        UNKNOWN: 'unknown',
    });


export const PAYMENT_RECONCILIATION_OUTCOMES =
    Object.freeze({
        RECONCILED: 'reconciled',

        DEFERRED: 'deferred',

        SKIPPED: 'skipped',

        REVIEW_REQUIRED: 'review_required',

        FAILED: 'failed',
    });


const LIMITS =
    PAYMENT_RECONCILIATION_LIMITS;

const STATUSES =
    PAYMENT_RECONCILIATION_STATUSES;

const OUTCOMES =
    PAYMENT_RECONCILIATION_OUTCOMES;


const SUPPORTED_PROVIDERS = new Set(
    Object.values(
        PAYMENT_RECONCILIATION_PROVIDERS,
    ),
);


const RECONCILABLE_STATUSES = new Set([
    'initiated',
    'pending',
    'processing',
    'authorized',
]);


const TERMINAL_PROVIDER_STATUSES = new Set([
    STATUSES.PAID,
    STATUSES.FAILED,
    STATUSES.CANCELLED,
    STATUSES.EXPIRED,
]);


/* =========================================================
   2. ERROR HANDLING
========================================================= */

export class PaymentReconciliationError extends Error {
    constructor(code) {
        super(
            'Payment reconciliation could not complete.',
        );

        this.name =
            'PaymentReconciliationError';

        this.code = code;
    }
}


function fail(code) {
    throw new PaymentReconciliationError(code);
}


/* =========================================================
   3. VALIDATION HELPERS
========================================================= */

function normalizeInteger(
    value,
    minimum,
    maximum,
    field,
) {
    if (
        !Number.isSafeInteger(value)
        || value < minimum
        || value > maximum
    ) {
        throw new TypeError(
            `Invalid reconciliation configuration: ${field}.`,
        );
    }

    return value;
}


function normalizeIdentifier(value) {
    const id = String(value ?? '');

    if (
        !/^[a-zA-Z0-9_-]{1,128}$/u.test(id)
    ) {
        fail(
            'INVALID_PAYMENT_IDENTIFIER',
        );
    }

    return id;
}


function normalizeReference(value) {
    if (
        typeof value !== 'string'
        || value.length < 1
        || value.length >
            LIMITS.MAX_REFERENCE_LENGTH
        || /[\u0000-\u001f\u007f]/u.test(value)
    ) {
        fail(
            'INVALID_PAYMENT_PROVIDER_REFERENCE',
        );
    }

    return value;
}


function normalizeCurrency(value) {
    if (
        typeof value !== 'string'
        || !/^[A-Z]{3}$/u.test(value)
    ) {
        fail(
            'INVALID_PAYMENT_CURRENCY',
        );
    }

    return value;
}


function normalizeAmountMinor(value) {
    const amount = String(value ?? '');

    if (
        !/^[1-9][0-9]{0,17}$/u.test(amount)
    ) {
        fail(
            'INVALID_PAYMENT_AMOUNT',
        );
    }

    return amount;
}


function assertExecutionContext(context) {
    if (
        !context
        || typeof context.throwIfCancelled !== 'function'
        || typeof context.assertLockOwnership !== 'function'
    ) {
        fail(
            'INVALID_RECONCILIATION_EXECUTION_CONTEXT',
        );
    }

    context.throwIfCancelled();
}


/* =========================================================
   4. PROVIDER ADAPTER REGISTRY

   Each adapter must expose a read-only status
   verification operation.

   It must never initiate a payment.
========================================================= */

export function createPaymentReconciliationProviderRegistry(
    providers = {},
) {
    if (
        !providers
        || typeof providers !== 'object'
        || Array.isArray(providers)
    ) {
        fail(
            'INVALID_PAYMENT_PROVIDER_REGISTRY',
        );
    }

    const registry = new Map();

    for (
        const [name, adapter]
        of Object.entries(providers)
    ) {
        if (
            !SUPPORTED_PROVIDERS.has(name)
            || !adapter
            || typeof adapter.queryPaymentStatus !== 'function'
        ) {
            fail(
                'INVALID_PAYMENT_PROVIDER_ADAPTER',
            );
        }

        registry.set(
            name,

            Object.freeze({
                queryPaymentStatus:
                    adapter.queryPaymentStatus.bind(
                        adapter,
                    ),
            }),
        );
    }

    return Object.freeze({
        has(provider) {
            return registry.has(provider);
        },

        get(provider) {
            return registry.get(provider) ?? null;
        },

        list() {
            return Array.from(
                registry.keys(),
            );
        },
    });
}


/* =========================================================
   5. PERSISTENCE ADAPTER CONTRACT

   Required operations:

   listCandidates(options)
   claimCandidate(options)
   applyVerifiedResult(options)
   deferCandidate(options)
   flagForReview(options)
   releaseClaim(options)

   Claims must be atomic, expiring and fenced.

   Settlement must use the existing transactional
   payment and order state transition logic.
========================================================= */

export function validateReconciliationPersistence(
    persistence,
) {
    const required = [
        'listCandidates',

        'claimCandidate',

        'applyVerifiedResult',

        'deferCandidate',

        'flagForReview',

        'releaseClaim',
    ];

    if (
        !persistence
        || typeof persistence !== 'object'
    ) {
        fail(
            'PAYMENT_RECONCILIATION_PERSISTENCE_UNAVAILABLE',
        );
    }

    for (const operation of required) {
        if (
            typeof persistence[operation] !== 'function'
        ) {
            fail(
                'INVALID_PAYMENT_RECONCILIATION_PERSISTENCE',
            );
        }
    }

    return persistence;
}


/* =========================================================
   6. PAYMENT CANDIDATE VALIDATION
========================================================= */

export function normalizePaymentReconciliationCandidate(
    candidate,
) {
    if (
        !candidate
        || typeof candidate !== 'object'
    ) {
        fail(
            'INVALID_PAYMENT_RECONCILIATION_CANDIDATE',
        );
    }

    if (
        !SUPPORTED_PROVIDERS.has(
            candidate.provider,
        )
    ) {
        fail(
            'UNSUPPORTED_RECONCILIATION_PROVIDER',
        );
    }

    if (
        !RECONCILABLE_STATUSES.has(
            candidate.status,
        )
    ) {
        fail(
            'PAYMENT_NOT_RECONCILABLE',
        );
    }

    return Object.freeze({
        paymentId:
            normalizeIdentifier(
                candidate.paymentId,
            ),

        orderId:
            normalizeIdentifier(
                candidate.orderId,
            ),

        provider:
            candidate.provider,

        providerReference:
            normalizeReference(
                candidate.providerReference,
            ),

        status:
            candidate.status,

        currency:
            normalizeCurrency(
                candidate.currency,
            ),

        amountMinor:
            normalizeAmountMinor(
                candidate.amountMinor,
            ),

        attemptCount:
            normalizeInteger(
                candidate.attemptCount ?? 0,
                0,
                100000,
                'attemptCount',
            ),
    });
}


/* =========================================================
   7. VERIFIED PROVIDER RESPONSE VALIDATION
========================================================= */

export function normalizeVerifiedPaymentResult(
    response,
    candidate,
) {
    if (
        !response
        || typeof response !== 'object'
        || response.verified !== true
    ) {
        fail(
            'UNVERIFIED_PAYMENT_PROVIDER_RESPONSE',
        );
    }

    if (
        response.provider !== candidate.provider
        || response.providerReference !==
            candidate.providerReference
    ) {
        fail(
            'PAYMENT_PROVIDER_REFERENCE_MISMATCH',
        );
    }

    if (
        !Object.values(STATUSES).includes(
            response.status,
        )
    ) {
        fail(
            'UNKNOWN_PROVIDER_PAYMENT_STATUS',
        );
    }

    let amountMinor = null;

    let currency = null;

    let providerTransactionId = null;

    if (response.status === STATUSES.PAID) {
        amountMinor =
            normalizeAmountMinor(
                response.amountMinor,
            );

        currency =
            normalizeCurrency(
                response.currency,
            );

        providerTransactionId =
            normalizeReference(
                response.providerTransactionId,
            );

        if (
            amountMinor !== candidate.amountMinor
            || currency !== candidate.currency
        ) {
            fail(
                'PAYMENT_SETTLEMENT_AMOUNT_MISMATCH',
            );
        }
    }

    return Object.freeze({
        verified: true,

        provider:
            candidate.provider,

        providerReference:
            candidate.providerReference,

        providerTransactionId,

        status:
            response.status,

        amountMinor,

        currency,
    });
}


/* =========================================================
   8. DETERMINISTIC RECONCILIATION EVENT KEY
========================================================= */

export function createPaymentReconciliationEventKey(
    candidate,
    result,
) {
    const fingerprint = createHash('sha256')
        .update(
            JSON.stringify([
                'sue-payment-reconciliation-v1',

                candidate.paymentId,

                candidate.provider,

                candidate.providerReference,

                result.providerTransactionId,

                result.status,

                result.amountMinor,

                result.currency,
            ]),
            'utf8',
        )
        .digest('hex');

    return `reconcile:${fingerprint}`;
}


/* =========================================================
   9. RETRY POLICY
========================================================= */

export function calculatePaymentReconciliationDelay(
    attemptCount,
) {
    const attempt = normalizeInteger(
        attemptCount,
        0,
        100000,
        'attemptCount',
    );

    const exponent =
        Math.min(attempt, 10);

    return Math.min(
        LIMITS.DEFAULT_RETRY_DELAY_SECONDS
            * (2 ** exponent),

        LIMITS.MAX_RETRY_DELAY_SECONDS,
    );
}


/* =========================================================
   10. SERVICE FACTORY
========================================================= */

export function createPaymentReconciliationService({
    providers = {},

    persistence,

    minimumAgeSeconds =
    LIMITS.DEFAULT_MINIMUM_AGE_SECONDS,

    maxAttempts =
    LIMITS.MAX_ATTEMPTS,
} = {}) {
    const registry =
        createPaymentReconciliationProviderRegistry(
            providers,
        );

    const storage =
        validateReconciliationPersistence(
            persistence,
        );

    normalizeInteger(
        minimumAgeSeconds,
        30,
        86400,
        'minimumAgeSeconds',
    );

    normalizeInteger(
        maxAttempts,
        1,
        100,
        'maxAttempts',
    );


    /* ==============================================
       READINESS
    ============================================== */

    function getStatus() {
        const availableProviders =
            registry.list();

        return {
            available:
                availableProviders.length > 0,

            providers:
                availableProviders,

            persistenceConfigured: true,

            minimumAgeSeconds,

            maxAttempts,
        };
    }


    /* ==============================================
       CLAIMED PAYMENT RECONCILIATION
    ============================================== */

    async function reconcileCandidate(
        rawCandidate,
        context,
    ) {
        assertExecutionContext(context);

        const selected =
            normalizePaymentReconciliationCandidate(
                rawCandidate,
            );

        const adapter =
            registry.get(
                selected.provider,
            );

        if (!adapter) {
            return {
                outcome:
                    OUTCOMES.SKIPPED,
            };
        }

        await context.assertLockOwnership();

        context.throwIfCancelled();

        const claim =
            await storage.claimCandidate({
                paymentId:
                    selected.paymentId,

                provider:
                    selected.provider,

                providerReference:
                    selected.providerReference,

                minimumAgeSeconds,

                signal:
                    context.signal,
            });

        if (claim?.claimed !== true) {
            return {
                outcome:
                    OUTCOMES.SKIPPED,
            };
        }

        const claimToken =
            claim.claimToken;

        if (
            typeof claimToken !== 'string'
            || claimToken.length === 0
        ) {
            fail(
                'INVALID_PAYMENT_RECONCILIATION_CLAIM',
            );
        }

        try {
            const candidate =
                normalizePaymentReconciliationCandidate(
                    claim.candidate,
                );

            if (
                candidate.paymentId !==
                    selected.paymentId
                || candidate.provider !==
                    selected.provider
                || candidate.providerReference !==
                    selected.providerReference
            ) {
                fail(
                    'PAYMENT_RECONCILIATION_CLAIM_MISMATCH',
                );
            }

            context.throwIfCancelled();

            await context.assertLockOwnership();

            if (
                candidate.attemptCount >= maxAttempts
            ) {
                await storage.flagForReview({
                    paymentId:
                        candidate.paymentId,

                    claimToken,

                    reason:
                        'RECONCILIATION_ATTEMPT_LIMIT_REACHED',
                });

                return {
                    outcome:
                        OUTCOMES.REVIEW_REQUIRED,
                };
            }

            let response;

            try {
                response =
                    await adapter.queryPaymentStatus({
                        providerReference:
                            candidate.providerReference,

                        signal:
                            context.signal,
                    });
            } catch {
                context.throwIfCancelled();

                await context.assertLockOwnership();

                await storage.deferCandidate({
                    paymentId:
                        candidate.paymentId,

                    claimToken,

                    retryAfterSeconds:
                        calculatePaymentReconciliationDelay(
                            candidate.attemptCount,
                        ),

                    reason:
                        'PROVIDER_STATUS_QUERY_FAILED',
                });

                return {
                    outcome:
                        OUTCOMES.DEFERRED,
                };
            }

            context.throwIfCancelled();

            await context.assertLockOwnership();

            let verified;

            try {
                verified =
                    normalizeVerifiedPaymentResult(
                        response,
                        candidate,
                    );
            } catch (error) {
                await storage.flagForReview({
                    paymentId:
                        candidate.paymentId,

                    claimToken,

                    reason:
                        error instanceof
                            PaymentReconciliationError
                            ? error.code
                            : 'INVALID_PROVIDER_RESPONSE',
                });

                return {
                    outcome:
                        OUTCOMES.REVIEW_REQUIRED,
                };
            }

            if (
                !TERMINAL_PROVIDER_STATUSES.has(
                    verified.status,
                )
            ) {
                await storage.deferCandidate({
                    paymentId:
                        candidate.paymentId,

                    claimToken,

                    retryAfterSeconds:
                        calculatePaymentReconciliationDelay(
                            candidate.attemptCount,
                        ),

                    reason:
                        'PAYMENT_NOT_YET_FINAL',
                });

                return {
                    outcome:
                        OUTCOMES.DEFERRED,
                };
            }

            const eventKey =
                createPaymentReconciliationEventKey(
                    candidate,
                    verified,
                );

            context.throwIfCancelled();

            await context.assertLockOwnership();

            const applied =
                await storage.applyVerifiedResult({
                    paymentId:
                        candidate.paymentId,

                    orderId:
                        candidate.orderId,

                    claimToken,

                    eventKey,

                    expectedStatus:
                        candidate.status,

                    verifiedResult:
                        verified,

                    signal:
                        context.signal,
                });

            if (
                applied?.applied !== true
                && applied?.alreadyApplied !== true
            ) {
                fail(
                    'PAYMENT_RECONCILIATION_NOT_APPLIED',
                );
            }

            return {
                outcome:
                    OUTCOMES.RECONCILED,
            };
        } finally {
            await storage.releaseClaim({
                paymentId:
                    selected.paymentId,

                claimToken,
            });
        }
    }


    /* ==============================================
       BOUNDED RECONCILIATION BATCH
    ============================================== */

    async function reconcileBatch(context) {
        assertExecutionContext(context);

        if (!getStatus().available) {
            fail(
                'PAYMENT_RECONCILIATION_UNAVAILABLE',
            );
        }

        const batchSize =
            normalizeInteger(
                context.batchSize,
                1,
                LIMITS.MAX_BATCH_SIZE,
                'batchSize',
            );

        await context.assertLockOwnership();

        const candidates =
            await storage.listCandidates({
                providers:
                    registry.list(),

                statuses:
                    Array.from(
                        RECONCILABLE_STATUSES,
                    ),

                minimumAgeSeconds,

                limit:
                    batchSize,

                signal:
                    context.signal,
            });

        if (
            !Array.isArray(candidates)
            || candidates.length > batchSize
        ) {
            fail(
                'INVALID_PAYMENT_CANDIDATE_BATCH',
            );
        }

        const result = {
            completed: true,

            scanned: 0,

            reconciled: 0,

            deferred: 0,

            skipped: 0,

            reviewRequired: 0,

            failed: 0,
        };

        for (const candidate of candidates) {
            context.throwIfCancelled();

            await context.assertLockOwnership();

            result.scanned += 1;

            try {
                const item =
                    await reconcileCandidate(
                        candidate,
                        context,
                    );

                switch (item.outcome) {
                    case OUTCOMES.RECONCILED:
                        result.reconciled += 1;
                        break;

                    case OUTCOMES.DEFERRED:
                        result.deferred += 1;
                        break;

                    case OUTCOMES.SKIPPED:
                        result.skipped += 1;
                        break;

                    case OUTCOMES.REVIEW_REQUIRED:
                        result.reviewRequired += 1;
                        break;

                    default:
                        result.failed += 1;
                }
            } catch {
                context.throwIfCancelled();

                await context.assertLockOwnership();

                result.failed += 1;
            }
        }

        return result;
    }


    return Object.freeze({
        getStatus,

        reconcileCandidate,

        reconcileBatch,
    });
}


export default createPaymentReconciliationService;
