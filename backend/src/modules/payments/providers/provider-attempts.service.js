import { withTransaction } from '../../../config/database.js';
import { prepareTestProviderAttempt } from './provider-attempts.repository.js';

// Deliberately not mounted. Integration must authorize the payment ownership
// before using this internal, test-only entry point.
export function createInternalTestProviderAttempt(input) {
    return withTransaction((transaction) => prepareTestProviderAttempt(transaction, input));
}
