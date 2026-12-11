/* =========================================================
   SUE - Payment Reconciliation Background Job

   File:
   src/jobs/reconcile-payments.job.js
========================================================= */

import {
    JOB_NAMES,
    JOB_CATEGORIES,
} from './job.constants.js';

import {
    defineBackgroundJob,
} from './job.registry.js';

import {
    PAYMENT_RECONCILIATION_LIMITS,

    PaymentReconciliationError,
} from '../modules/payments/payments.reconciliation.js';


/* =========================================================
   1. JOB DEFAULTS
========================================================= */

export const PAYMENT_RECONCILIATION_JOB_DEFAULTS =
    Object.freeze({
        ENABLED: false,

        INTERVAL_MS: 60000,

        TIMEOUT_MS: 300000,

        STARTUP_DELAY_MS: 90000,

        BATCH_SIZE: 25,

        MAX_BATCH_SIZE: 100,
    });


/* =========================================================
   2. SERVICE READINESS
========================================================= */

function isReconciliationServiceValid(service) {
    return Boolean(
        service

        && typeof service.getStatus === 'function'

        && typeof service.reconcileBatch === 'function',
    );
}


export function getPaymentReconciliationJobReadiness(
    service,
) {
    if (!isReconciliationServiceValid(service)) {
        return {
            available: false,

            serviceConfigured: false,
        };
    }

    const status =
        service.getStatus();

    return {
        available:
            status?.available === true,

        serviceConfigured: true,

        persistenceConfigured:
            status?.persistenceConfigured === true,

        providers:
            Array.isArray(status?.providers)
                ? [...status.providers]
                : [],
    };
}


/* =========================================================
   3. JOB EXECUTION
========================================================= */

export async function runPaymentReconciliation(
    context,
    service,
) {
    if (
        !context
        || typeof context.throwIfCancelled !== 'function'
        || typeof context.assertLockOwnership !== 'function'
    ) {
        throw new PaymentReconciliationError(
            'INVALID_PAYMENT_JOB_CONTEXT',
        );
    }

    context.throwIfCancelled();

    const readiness =
        getPaymentReconciliationJobReadiness(
            service,
        );

    if (!readiness.available) {
        throw new PaymentReconciliationError(
            'PAYMENT_RECONCILIATION_UNAVAILABLE',
        );
    }

    await context.assertLockOwnership();

    context.throwIfCancelled();

    const result =
        await service.reconcileBatch(
            context,
        );

    context.throwIfCancelled();

    if (result?.completed !== true) {
        throw new PaymentReconciliationError(
            'PAYMENT_RECONCILIATION_INCOMPLETE',
        );
    }

    return result;
}


/* =========================================================
   4. JOB DEFINITION FACTORY
========================================================= */

export function createPaymentReconciliationJob({
    enabled =
    PAYMENT_RECONCILIATION_JOB_DEFAULTS.ENABLED,

    intervalMs =
    PAYMENT_RECONCILIATION_JOB_DEFAULTS.INTERVAL_MS,

    timeoutMs =
    PAYMENT_RECONCILIATION_JOB_DEFAULTS.TIMEOUT_MS,

    startupDelayMs =
    PAYMENT_RECONCILIATION_JOB_DEFAULTS.STARTUP_DELAY_MS,

    batchSize =
    PAYMENT_RECONCILIATION_JOB_DEFAULTS.BATCH_SIZE,

    reconciliationService = null,

    runOnStartup = true,
} = {}) {
    if (typeof enabled !== 'boolean') {
        throw new TypeError(
            'Invalid payment reconciliation enabled flag.',
        );
    }

    if (
        !Number.isSafeInteger(batchSize)
        || batchSize < 1
        || batchSize >
            PAYMENT_RECONCILIATION_LIMITS.MAX_BATCH_SIZE
    ) {
        throw new TypeError(
            'Invalid payment reconciliation batch size.',
        );
    }

    if (
        reconciliationService !== null
        && !isReconciliationServiceValid(
            reconciliationService,
        )
    ) {
        throw new PaymentReconciliationError(
            'INVALID_PAYMENT_RECONCILIATION_SERVICE',
        );
    }

    if (
        enabled
        && !getPaymentReconciliationJobReadiness(
            reconciliationService,
        ).available
    ) {
        throw new PaymentReconciliationError(
            'PAYMENT_RECONCILIATION_ACTIVATION_BLOCKED',
        );
    }

    return defineBackgroundJob({
        name:
            JOB_NAMES.RECONCILE_PAYMENTS
            ?? JOB_NAMES.PAYMENT_RECONCILIATION
            ?? 'reconcile-payments',

        category:
            JOB_CATEGORIES.PAYMENT
            ?? JOB_CATEGORIES.PAYMENTS
            ?? JOB_CATEGORIES.MAINTENANCE,

        description:
            'Verify unresolved provider payments and apply trusted reconciliation results.',

        enabled,

        intervalMs,

        timeoutMs,

        startupDelayMs,

        batchSize,

        runOnStartup,

        async handler(context) {
            return runPaymentReconciliation(
                context,

                reconciliationService,
            );
        },
    });
}


export default createPaymentReconciliationJob;
