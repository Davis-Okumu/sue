import { withTransaction } from '../../../config/database.js';
import * as repository from '../payments.repository.js';
import { createTestPaymentOrchestrator } from './provider-orchestration.js';

// Deliberately not mounted on public routes or background jobs.
// Callers must supply trusted sandbox adapters, never HTTP request values.
export function composeInternalTestPaymentOrchestration(adapters) {
    return createTestPaymentOrchestrator({
        transaction: withTransaction, repository, adapters,
    });
}
