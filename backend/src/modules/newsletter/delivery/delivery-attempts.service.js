import { withTransaction } from '../../../config/database.js';

import {
    CAMPAIGN_DELIVERY_ENABLED,
} from '../shared/newsletter.constants.js';

import * as repository from './delivery-attempts.repository.js';

function requireEnabled() {
    if (!CAMPAIGN_DELIVERY_ENABLED) {
        throw new Error('CAMPAIGN_DELIVERY_DISABLED');
    }
}

export async function beginDeliveryAttempt(claim, consent) {
    requireEnabled();

    return withTransaction(connection =>
        repository.allocateAttempt(
            connection,
            claim,
            consent,
        ),
    );
}

export async function markSubmissionStarted(claim, attemptId) {
    requireEnabled();

    return withTransaction(connection =>
        repository.recordSubmissionIntent(
            connection,
            claim,
            attemptId,
        ),
    );
}

export async function completeDeliveryAttempt(
    claim,
    attemptId,
    outcome,
) {
    return withTransaction(connection =>
        repository.finalizeAttempt(
            connection,
            claim,
            attemptId,
            outcome,
        ),
    );
}
